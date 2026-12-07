"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { requireGuide } from "@/lib/auth/guards";
import { getTranslator, resolveLocale } from "@/lib/i18n";
import { logAudit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { storeUpload, UploadError } from "@/lib/files";
import { parseEuroToCents } from "@/lib/money";
import { parseDateOnly, todayUtc } from "@/lib/dates";
import { resolveAvailability } from "@/lib/domain/availability";
import { BUSY_ASSIGNMENT_STATUSES } from "@/lib/domain/lifecycle";
import { getGuideBilling } from "@/lib/queries/billing";
import {
  applicationSchema,
  availabilityBlockSchema,
  documentUploadSchema,
  guideExperienceSchema,
  guidePricingSchema,
} from "@/lib/validation";
import {
  formString,
  formStrings,
  translatorFrom,
  validate,
  type FormState,
} from "./helpers";

const GUIDE_STEPS = [
  "personal",
  "classification",
  "languages",
  "expertise",
  "experience",
  "pricing",
  "availability",
  "verification",
  "review",
] as const;

/** Optional trimmed text: empty input becomes undefined instead of "". */
function optionalTextField(max: number) {
  return z
    .string()
    .trim()
    .max(max, "error.outOfRange")
    .optional()
    .transform((value) => (value === "" ? undefined : value));
}

function revalidateGuide(locale: string) {
  revalidatePath(`/${locale}/dashboard/guide`, "layout");
  revalidatePath(`/${locale}/guides`, "page");
}

function uploadMessage(t: ReturnType<typeof getTranslator>, error: unknown): string {
  if (error instanceof UploadError) {
    if (error.code === "fileTooLarge") return t("error.fileTooLarge");
    if (error.code === "fileType") return t("error.fileType");
    if (error.code === "empty") return t("error.required");
  }
  return t("error.uploadFailed");
}

const personalSchema = z.object({
  displayName: z.string().trim().min(2, "error.required").max(120, "error.outOfRange"),
  headline: optionalTextField(160),
  professionalTitle: optionalTextField(120),
  phone: z
    .string()
    .trim()
    .max(32)
    .regex(/^[+()\d\s.-]{6,32}$/, "error.invalidPhone")
    .optional()
    .or(z.literal("")),
});

const classificationSchema = z.object({
  baseCityId: z.string().trim().min(1, "error.required"),
  guideType: z.enum(["LICENSED_GUIDE", "TOUR_LEADER", "LOCAL_GUIDE", "DRIVER_GUIDE", "LOCAL_EXPERT"], {
    errorMap: () => ({ message: "error.required" }),
  }),
  maxGroupSize: z.coerce.number().int().min(1, "error.outOfRange").max(500, "error.outOfRange").optional(),
});

/* ------------------------------------------------------------------ profile */

export async function savePersonalStepAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);

  const parsed = validate(
    personalSchema,
    {
      displayName: formString(formData, "displayName"),
      headline: formString(formData, "headline"),
      professionalTitle: formString(formData, "professionalTitle"),
      phone: formString(formData, "phone"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const photo = formData.get("photo") as File | null;
  let photoFileId: string | undefined;
  if (photo && photo.size > 0) {
    try {
      const stored = await storeUpload(photo, "guide_photo", user.id);
      photoFileId = stored.id;
    } catch (error) {
      return { error: uploadMessage(t, error) };
    }
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { phone: parsed.data.phone || null },
    }),
    prisma.guideProfile.update({
      where: { id: user.guideProfileId },
      data: {
        displayName: parsed.data.displayName,
        headline: parsed.data.headline ?? null,
        professionalTitle: parsed.data.professionalTitle ?? null,
        ...(photoFileId ? { photoFileId } : {}),
      },
    }),
  ]);

  await logAudit({
    actorId: user.id,
    action: "guide.profile.personal_updated",
    entityType: "GuideProfile",
    entityId: user.guideProfileId,
    metadata: { photoUpdated: Boolean(photoFileId) },
  });
  revalidateGuide(locale);
  redirect(`/${locale}/dashboard/guide/profile?step=classification&saved=1`);
}

export async function saveClassificationStepAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);

  const parsed = validate(
    classificationSchema,
    {
      baseCityId: formString(formData, "baseCityId"),
      guideType: formString(formData, "guideType"),
      maxGroupSize: formString(formData, "maxGroupSize"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const city = await prisma.city.findUnique({ where: { id: parsed.data.baseCityId } });
  if (!city || !city.isActive) {
    return { fieldErrors: { baseCityId: t("error.invalidInput") }, error: t("error.invalidInput") };
  }

  await prisma.guideProfile.update({
    where: { id: user.guideProfileId },
    data: {
      baseCityId: parsed.data.baseCityId,
      guideType: parsed.data.guideType,
      maxGroupSize: parsed.data.maxGroupSize ?? null,
    },
  });
  await logAudit({
    actorId: user.id,
    action: "guide.profile.classification_updated",
    entityType: "GuideProfile",
    entityId: user.guideProfileId,
  });
  revalidateGuide(locale);
  redirect(`/${locale}/dashboard/guide/profile?step=languages&saved=1`);
}

export async function saveLanguagesStepAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);

  const codes = formStrings(formData, "languageCodes");
  if (codes.length === 0) {
    return { error: t("error.required"), fieldErrors: { languageCodes: t("error.required") } };
  }
  const allowed = new Set(["NATIVE", "FLUENT", "PROFESSIONAL", "INTERMEDIATE", "BASIC"]);
  const rows = codes.map((code) => {
    const proficiency = formString(formData, `proficiency_${code}`);
    return {
      languageCode: code,
      proficiency: (allowed.has(proficiency) ? proficiency : "PROFESSIONAL") as
        | "NATIVE"
        | "FLUENT"
        | "PROFESSIONAL"
        | "INTERMEDIATE"
        | "BASIC",
    };
  });

  const validLanguages = await prisma.language.findMany({
    where: { code: { in: codes }, isActive: true },
    select: { code: true },
  });
  const validCodes = new Set(validLanguages.map((l) => l.code));
  if (validCodes.size !== codes.length) {
    return { error: t("error.invalidInput") };
  }

  await prisma.$transaction([
    prisma.guideLanguage.deleteMany({ where: { guideProfileId: user.guideProfileId } }),
    prisma.guideLanguage.createMany({
      data: rows.map((row) => ({ ...row, guideProfileId: user.guideProfileId })),
    }),
  ]);
  await logAudit({
    actorId: user.id,
    action: "guide.profile.languages_updated",
    entityType: "GuideProfile",
    entityId: user.guideProfileId,
    metadata: { count: rows.length },
  });
  revalidateGuide(locale);
  redirect(`/${locale}/dashboard/guide/profile?step=expertise&saved=1`);
}

export async function saveExpertiseStepAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);

  const categoryIds = formStrings(formData, "categoryIds");
  const valid = await prisma.expertiseCategory.findMany({
    where: { id: { in: categoryIds }, isActive: true },
    select: { id: true },
  });

  await prisma.$transaction([
    prisma.guideExpertise.deleteMany({ where: { guideProfileId: user.guideProfileId } }),
    valid.length > 0
      ? prisma.guideExpertise.createMany({
          data: valid.map((category) => ({
            guideProfileId: user.guideProfileId,
            categoryId: category.id,
          })),
        })
      : prisma.guideExpertise.deleteMany({ where: { id: "__none__" } }),
  ]);
  await logAudit({
    actorId: user.id,
    action: "guide.profile.expertise_updated",
    entityType: "GuideProfile",
    entityId: user.guideProfileId,
    metadata: { count: valid.length },
  });
  revalidateGuide(locale);
  redirect(`/${locale}/dashboard/guide/profile?step=experience&saved=1`);
}

export async function saveExperienceStepAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);

  const parsed = validate(
    guideExperienceSchema,
    {
      yearsExperience: formString(formData, "yearsExperience"),
      bio: formString(formData, "bio"),
      maxGroupSize: formString(formData, "maxGroupSize") || undefined,
      portfolio: undefined,
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const cityIds = formStrings(formData, "cityIds");
  const validCities = await prisma.city.findMany({
    where: { id: { in: cityIds }, isActive: true },
    select: { id: true },
  });

  const cv = formData.get("cv") as File | null;
  let cvFileId: string | undefined;
  if (cv && cv.size > 0) {
    try {
      const stored = await storeUpload(cv, "guide_cv", user.id);
      cvFileId = stored.id;
    } catch (error) {
      return { error: uploadMessage(t, error) };
    }
  }

  await prisma.guideProfile.update({
    where: { id: user.guideProfileId },
    data: {
      yearsExperience: parsed.data.yearsExperience,
      bio: parsed.data.bio,
      maxGroupSize: parsed.data.maxGroupSize ?? null,
      ...(cvFileId ? { cvFileId } : {}),
    },
  });

  await prisma.$transaction([
    prisma.guideDestination.deleteMany({ where: { guideProfileId: user.guideProfileId } }),
    validCities.length > 0
      ? prisma.guideDestination.createMany({
          data: validCities.map((city) => ({
            guideProfileId: user.guideProfileId,
            cityId: city.id,
          })),
        })
      : prisma.guideDestination.deleteMany({ where: { id: "__none__" } }),
  ]);

  await logAudit({
    actorId: user.id,
    action: "guide.profile.experience_updated",
    entityType: "GuideProfile",
    entityId: user.guideProfileId,
    metadata: { destinations: validCities.length, cvUpdated: Boolean(cvFileId) },
  });
  revalidateGuide(locale);
  redirect(`/${locale}/dashboard/guide/profile?step=pricing&saved=1`);
}

export async function savePricingStepAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);

  const daily = parseEuroToCents(formString(formData, "dailyRate"));
  const halfDay = parseEuroToCents(formString(formData, "halfDayRate"));
  const hourly = parseEuroToCents(formString(formData, "hourlyRate"));
  if (daily === null) {
    return { error: t("error.outOfRange"), fieldErrors: { dailyRate: t("error.outOfRange") } };
  }

  const parsed = validate(
    guidePricingSchema,
    {
      dailyRateCents: daily,
      halfDayRateCents: halfDay ?? undefined,
      hourlyRateCents: hourly ?? undefined,
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  await prisma.guideProfile.update({
    where: { id: user.guideProfileId },
    data: {
      dailyRateCents: parsed.data.dailyRateCents,
      halfDayRateCents: parsed.data.halfDayRateCents ?? null,
      hourlyRateCents: parsed.data.hourlyRateCents ?? null,
      currency: "EUR",
    },
  });
  await logAudit({
    actorId: user.id,
    action: "guide.profile.pricing_updated",
    entityType: "GuideProfile",
    entityId: user.guideProfileId,
    metadata: { dailyRateCents: parsed.data.dailyRateCents },
  });
  revalidateGuide(locale);
  redirect(`/${locale}/dashboard/guide/profile?step=availability&saved=1`);
}

export async function setProfileVisibilityAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);
  const visible = formString(formData, "visible") === "1";

  await prisma.guideProfile.update({
    where: { id: user.guideProfileId },
    data: { isPublic: visible, visibleInSearch: visible },
  });
  await logAudit({
    actorId: user.id,
    action: "guide.profile.visibility_changed",
    entityType: "GuideProfile",
    entityId: user.guideProfileId,
    metadata: { visible },
  });
  revalidateGuide(locale);
  return { ok: t("guide.profile.saved") };
}

export async function publishProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);

  const profile = await prisma.guideProfile.findUnique({
    where: { id: user.guideProfileId },
    include: { _count: { select: { languages: true, destinations: true, expertise: true } } },
  });
  if (!profile) return { error: t("error.notFound") };

  const missing: string[] = [];
  if (!profile.baseCityId) missing.push(t("guide.profile.baseCity"));
  if (!profile.guideType) missing.push(t("guide.profile.guideType"));
  if (!profile.bio || profile.bio.length < 60) missing.push(t("guide.profile.bioHelp"));
  if (!profile.dailyRateCents) missing.push(t("guide.profile.step.pricing"));
  if (profile._count.languages === 0) missing.push(t("guide.profile.step.languages"));
  if (missing.length > 0) {
    return { error: t("guide.publish.incomplete", { fields: missing.join(", ") }) };
  }

  if (env.guideVerificationRequiredForListing && profile.verificationStatus !== "APPROVED") {
    return { error: t("guide.verification.requiredForListing") };
  }

  await prisma.guideProfile.update({
    where: { id: user.guideProfileId },
    data: { isPublic: true, visibleInSearch: true },
  });
  await logAudit({
    actorId: user.id,
    action: "guide.profile.published",
    entityType: "GuideProfile",
    entityId: user.guideProfileId,
  });
  revalidateGuide(locale);
  return { ok: t("guide.profile.published") };
}

/* -------------------------------------------------------------- verification */

export async function uploadDocumentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);

  const parsed = validate(
    documentUploadSchema,
    {
      type: formString(formData, "type"),
      issuedBy: formString(formData, "issuedBy"),
      expiresAt: formString(formData, "expiresAt"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const expiresAt = parsed.data.expiresAt ? parseDateOnly(parsed.data.expiresAt) : null;
  if (parsed.data.expiresAt && !expiresAt) {
    return { error: t("error.invalidInput"), fieldErrors: { expiresAt: t("error.invalidInput") } };
  }

  const file = formData.get("file") as File | null;
  let stored;
  try {
    stored = await storeUpload(file, "guide_document", user.id);
  } catch (error) {
    return { error: uploadMessage(t, error), fieldErrors: { file: uploadMessage(t, error) } };
  }

  const document = await prisma.guideDocument.create({
    data: {
      guideProfileId: user.guideProfileId,
      fileId: stored.id,
      type: parsed.data.type,
      status: "PENDING",
      issuedBy: parsed.data.issuedBy ?? null,
      expiresAt,
    },
  });

  const profile = await prisma.guideProfile.findUnique({ where: { id: user.guideProfileId } });
  const statusesNeedingSubmission = [
    "NOT_SUBMITTED",
    "REJECTED",
    "ADDITIONAL_INFO_REQUIRED",
    "EXPIRED",
  ] as const;
  if (profile && statusesNeedingSubmission.includes(profile.verificationStatus as never)) {
    await prisma.guideProfile.update({
      where: { id: user.guideProfileId },
      data: { verificationStatus: "PENDING", verificationSubmittedAt: new Date() },
    });
  }

  await prisma.guideVerification.create({
    data: {
      guideProfileId: user.guideProfileId,
      status: "PENDING",
      documentId: document.id,
      notes: "Document submitted for review.",
    },
  });

  const admins = await prisma.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" } });
  for (const admin of admins) {
    await notify({
      userId: admin.id,
      type: "SYSTEM",
      titleKey: "notify.guideVerificationSubmitted.title",
      bodyKey: "notify.guideVerificationSubmitted.body",
      params: { name: user.fullName },
      link: `/${locale}/dashboard/admin/verification`,
      email: false,
    });
  }

  await logAudit({
    actorId: user.id,
    action: "guide.document.uploaded",
    entityType: "GuideDocument",
    entityId: document.id,
    metadata: { type: parsed.data.type },
  });
  revalidateGuide(locale);
  return { ok: t("guide.verification.submitted") };
}

/** Form action (confirmation dialog flow): deletes a pending document and redirects back. */
export async function deleteDocumentFormAction(formData: FormData): Promise<void> {
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);
  const documentId = formString(formData, "documentId");
  const back = `/${locale}/dashboard/guide/verification`;

  const document = await prisma.guideDocument.findFirst({
    where: { id: documentId, guideProfileId: user.guideProfileId },
  });
  if (!document) redirect(`${back}?error=notFound`);
  if (document.status === "APPROVED") redirect(`${back}?error=approved`);

  await prisma.$transaction([
    prisma.guideVerification.deleteMany({ where: { documentId: document.id } }),
    prisma.guideDocument.delete({ where: { id: document.id } }),
    prisma.fileObject.update({ where: { id: document.fileId }, data: { deletedAt: new Date() } }),
  ]);
  await logAudit({
    actorId: user.id,
    action: "guide.document.deleted",
    entityType: "GuideDocument",
    entityId: document.id,
  });
  revalidateGuide(locale);
  redirect(`${back}?ok=deleted`);
}

/* ---------------------------------------------------------------- availability */

export async function addAvailabilityBlockAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);

  const parsed = validate(
    availabilityBlockSchema,
    {
      startDate: formString(formData, "startDate"),
      endDate: formString(formData, "endDate"),
      type: formString(formData, "type"),
      note: formString(formData, "note"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const start = parseDateOnly(parsed.data.startDate);
  const end = parseDateOnly(parsed.data.endDate);
  if (!start || !end) {
    return { error: t("error.invalidInput") };
  }

  const assignments = await prisma.assignment.findMany({
    where: {
      guideProfileId: user.guideProfileId,
      status: { in: ["ACCEPTED", "CONFIRMED", "IN_PROGRESS"] },
    },
    select: { startDate: true, endDate: true },
  });
  const conflict = assignments.some((a) => a.startDate <= end && start <= a.endDate);
  if (conflict) {
    return { error: t("guide.availability.conflict"), fieldErrors: { startDate: t("guide.availability.conflict") } };
  }

  await prisma.availabilityBlock.create({
    data: {
      guideProfileId: user.guideProfileId,
      startDate: start,
      endDate: end,
      type: parsed.data.type,
      note: parsed.data.note ?? null,
    },
  });
  await logAudit({
    actorId: user.id,
    action: "guide.availability.block_added",
    entityType: "GuideProfile",
    entityId: user.guideProfileId,
    metadata: { start: parsed.data.startDate, end: parsed.data.endDate, type: parsed.data.type },
  });
  revalidateGuide(locale);
  return { ok: t("guide.availability.blockAdded") };
}

export async function deleteAvailabilityBlockAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);
  const blockId = formString(formData, "blockId");

  const result = await prisma.availabilityBlock.deleteMany({
    where: { id: blockId, guideProfileId: user.guideProfileId },
  });
  if (result.count === 0) return { error: t("error.notFound") };

  await logAudit({
    actorId: user.id,
    action: "guide.availability.block_removed",
    entityType: "AvailabilityBlock",
    entityId: blockId,
  });
  revalidateGuide(locale);
  return { ok: t("guide.availability.blockRemoved") };
}

export async function setAvailabilityRuleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);

  const weekday = Number(formString(formData, "weekday"));
  const type = formString(formData, "type");
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
    return { error: t("error.invalidInput") };
  }
  if (type !== "AVAILABLE" && type !== "UNAVAILABLE") {
    return { error: t("error.invalidInput") };
  }

  await prisma.availabilityRule.upsert({
    where: { guideProfileId_weekday: { guideProfileId: user.guideProfileId, weekday } },
    create: { guideProfileId: user.guideProfileId, weekday, type },
    update: { type },
  });
  await logAudit({
    actorId: user.id,
    action: "guide.availability.rule_set",
    entityType: "GuideProfile",
    entityId: user.guideProfileId,
    metadata: { weekday, type },
  });
  revalidateGuide(locale);
  return { ok: t("guide.availability.blockAdded") };
}

export async function removeAvailabilityRuleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);
  const weekday = Number(formString(formData, "weekday"));
  if (!Number.isInteger(weekday)) return { error: t("error.invalidInput") };

  await prisma.availabilityRule.deleteMany({
    where: { guideProfileId: user.guideProfileId, weekday },
  });
  await logAudit({
    actorId: user.id,
    action: "guide.availability.rule_removed",
    entityType: "GuideProfile",
    entityId: user.guideProfileId,
    metadata: { weekday },
  });
  revalidateGuide(locale);
  return { ok: t("guide.availability.blockRemoved") };
}

/* ---------------------------------------------------------------- marketplace */

export async function applyToListingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);
  const listingId = formString(formData, "listingId");

  const requestedRateCents = parseEuroToCents(formString(formData, "requestedRate"));
  if (requestedRateCents === null) {
    return {
      error: t("error.outOfRange"),
      fieldErrors: { requestedRate: t("error.outOfRange") },
    };
  }

  const parsed = validate(
    applicationSchema,
    {
      listingId,
      coverMessage: formString(formData, "coverMessage"),
      requestedRateCents,
      confirmAvailability: formString(formData, "confirmAvailability"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const today = todayUtc();
  const listing = await prisma.jobListing.findFirst({
    where: { id: listingId, status: "PUBLISHED", deletedAt: null },
  });
  if (!listing) return { error: t("error.notFound") };
  if (listing.applicationDeadline < today) return { error: t("guide.opportunities.expired") };
  if (listing.publishedUntil && listing.publishedUntil < today) {
    return { error: t("guide.opportunities.expired") };
  }

  const duplicate = await prisma.application.findUnique({
    where: { listingId_guideProfileId: { listingId, guideProfileId: user.guideProfileId } },
  });
  if (duplicate) return { error: t("guide.opportunities.duplicate") };

  const billing = await getGuideBilling(user.id, user.guideProfileId);
  const applicationLimit = billing.entitlements?.applicationLimit ?? null;
  const withinLimit = applicationLimit === null || billing.usedThisMonth < applicationLimit;
  if (!withinLimit) {
    return { error: t("guide.opportunities.limitReached") };
  }

  const [blocks, rules, assignments] = await Promise.all([
    prisma.availabilityBlock.findMany({
      where: { guideProfileId: user.guideProfileId },
      select: { startDate: true, endDate: true, type: true },
    }),
    prisma.availabilityRule.findMany({
      where: { guideProfileId: user.guideProfileId },
      select: { weekday: true, type: true },
    }),
    prisma.assignment.findMany({
      where: {
        guideProfileId: user.guideProfileId,
        status: { in: BUSY_ASSIGNMENT_STATUSES },
      },
      select: { startDate: true, endDate: true },
    }),
  ]);
  const verdict = resolveAvailability({
    start: listing.startDate,
    end: listing.endDate,
    blocks,
    rules,
    assignments,
  });
  if (verdict.reason === "BLOCKED" || verdict.reason === "ASSIGNMENT") {
    return { error: t("guide.opportunities.notAvailable") };
  }

  const attachment = formData.get("attachment") as File | null;
  let attachmentFileId: string | null = null;
  if (attachment && attachment.size > 0) {
    try {
      const stored = await storeUpload(attachment, "application_attachment", user.id);
      attachmentFileId = stored.id;
    } catch (error) {
      return { error: uploadMessage(t, error), fieldErrors: { attachment: uploadMessage(t, error) } };
    }
  }

  let application;
  try {
    application = await prisma.application.create({
      data: {
        listingId: listing.id,
        guideProfileId: user.guideProfileId,
        coverMessage: parsed.data.coverMessage,
        requestedRateCents: parsed.data.requestedRateCents,
        availabilityConfirmed: true,
        status: "SUBMITTED",
        ...(attachmentFileId
          ? { attachments: { create: { fileId: attachmentFileId } } }
          : {}),
      },
    });
  } catch (error) {
    // Unique constraint (listingId, guideProfileId): a concurrent duplicate.
    if (typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002") {
      return { error: t("guide.opportunities.duplicate") };
    }
    throw error;
  }

  const members = await prisma.agencyMember.findMany({
    where: { agencyId: listing.agencyId },
    include: { user: true },
    orderBy: { createdAt: "asc" },
  });
  for (const member of members) {
    await notify({
      userId: member.userId,
      type: "NEW_APPLICATION",
      titleKey: "notify.newApplication.title",
      bodyKey: "notify.newApplication.body",
      params: { guide: user.fullName, listing: listing.title },
      link: `/${locale}/dashboard/agency/applications`,
      email: member.role === "OWNER",
    });
  }

  await logAudit({
    actorId: user.id,
    action: "guide.application.submitted",
    entityType: "Application",
    entityId: application.id,
    metadata: { listingId: listing.id, requestedRateCents: parsed.data.requestedRateCents },
  });
  await prisma.analyticsEvent.create({
    data: {
      type: "application.submitted",
      userId: user.id,
      guideProfileId: user.guideProfileId,
      cityId: listing.cityId,
    },
  });
  revalidateGuide(locale);
  revalidatePath(`/${locale}/dashboard/guide/opportunities`);
  return { ok: t("guide.opportunities.submitted") };
}

export async function withdrawApplicationAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);
  const applicationId = formString(formData, "applicationId");

  const application = await prisma.application.findFirst({
    where: { id: applicationId, guideProfileId: user.guideProfileId },
  });
  if (!application) return { error: t("error.notFound") };
  if (!["SUBMITTED", "VIEWED", "SHORTLISTED"].includes(application.status)) {
    return { error: t("error.forbidden") };
  }

  await prisma.application.update({
    where: { id: application.id },
    data: { status: "WITHDRAWN", decidedAt: new Date() },
  });
  await logAudit({
    actorId: user.id,
    action: "guide.application.withdrawn",
    entityType: "Application",
    entityId: application.id,
  });
  revalidateGuide(locale);
  return { ok: t("guide.applications.withdrawn") };
}

/* ------------------------------------------------------------------- account */

export async function saveNotificationPreferencesAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);

  const emailEnabled = formString(formData, "emailEnabled") === "on";
  const marketingOptIn = formString(formData, "marketingOptIn") === "on";

  await prisma.notificationPreference.upsert({
    where: { userId: user.id },
    create: { userId: user.id, emailEnabled, marketingOptIn },
    update: { emailEnabled, marketingOptIn },
  });
  await logAudit({
    actorId: user.id,
    action: "account.notification_preferences_updated",
    entityType: "User",
    entityId: user.id,
    metadata: { emailEnabled, marketingOptIn },
  });
  return { ok: t("toast.saved") };
}

export async function requestDataExportAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);

  await prisma.supportTicket.create({
    data: {
      userId: user.id,
      name: user.fullName,
      email: user.email,
      subject: "GDPR data export request",
      message: `Data export requested from the guide dashboard. Account: ${user.email}.`,
      priority: "high",
    },
  });
  await logAudit({
    actorId: user.id,
    action: "account.data_export_requested",
    entityType: "User",
    entityId: user.id,
  });
  return { ok: t("guide.settings.exportRequested") };
}

export async function requestAccountDeletionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);

  if (formString(formData, "confirm") !== "DELETE") {
    return {
      error: t("account.deleteConfirm"),
      fieldErrors: { confirm: t("account.deleteConfirm") },
    };
  }

  const activeAssignments = await prisma.assignment.count({
    where: {
      guideProfileId: user.guideProfileId,
      status: { in: ["CONFIRMED", "IN_PROGRESS"] },
    },
  });
  if (activeAssignments > 0) {
    return { error: t("guide.settings.cannotDeleteActive") };
  }

  await prisma.supportTicket.create({
    data: {
      userId: user.id,
      name: user.fullName,
      email: user.email,
      subject: "Account deletion request",
      message:
        "Deletion requested from the guide settings page. This requires manual review because invoices, reviews and commission records must be retained for statutory periods.",
      priority: "high",
    },
  });
  await logAudit({
    actorId: user.id,
    action: "account.deletion_requested",
    entityType: "User",
    entityId: user.id,
  });
  return { ok: t("account.deleted") };
}

export type GuideStep = (typeof GUIDE_STEPS)[number];
