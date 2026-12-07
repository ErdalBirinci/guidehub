"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ListingStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { resolveLocale } from "@/lib/i18n";
import { requireAgency, assertAgencyAccess } from "@/lib/auth/guards";
import { logAudit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { getSetting } from "@/lib/settings";
import { parseDateOnly, addDays, todayUtc } from "@/lib/dates";
import { parseEuroToCents } from "@/lib/money";
import { listingSlug } from "@/lib/slug";
import { LISTING_TRANSITIONS, canTransition } from "@/lib/domain/lifecycle";
import { listingSchema } from "@/lib/validation";
import {
  formString,
  formStrings,
  formBool,
  translatorFrom,
  validate,
  type FormState,
} from "./helpers";

function listingsPath(locale: string, suffix = ""): string {
  return `/${locale}/dashboard/agency/listings${suffix}`;
}

async function requiresModeration(): Promise<boolean> {
  if (env.listingModeration) return true;
  return Boolean(await getSetting("listings.requireModeration"));
}

/** Create or update a listing owned by the current agency. */
export async function saveListingAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OPERATIONS");

  const id = formString(formData, "id");
  const publishNow = formBool(formData, "publishNow");

  const budgetCents = parseEuroToCents(formString(formData, "dailyBudgetEuro"));
  if (budgetCents === null) {
    return { error: t("error.invalidInput"), fieldErrors: { dailyBudgetEuro: t("error.invalidInput") } };
  }

  const requestedCity = await prisma.city.findFirst({
    where: { id: formString(formData, "cityId"), isActive: true },
    select: { id: true, countryCode: true },
  });
  if (!requestedCity) {
    return { error: t("error.required"), fieldErrors: { cityId: t("error.required") } };
  }

  const parsed = validate(
    listingSchema,
    {
      title: formString(formData, "title"),
      countryCode: requestedCity.countryCode,
      cityId: requestedCity.id,
      startDate: formString(formData, "startDate"),
      endDate: formString(formData, "endDate"),
      groupSize: formString(formData, "groupSize"),
      dailyBudgetCents: budgetCents,
      guideType: formString(formData, "guideType") || undefined,
      description: formString(formData, "description"),
      requirements: formString(formData, "requirements"),
      applicationDeadline: formString(formData, "applicationDeadline"),
      durationDays: formString(formData, "durationDays"),
      languageCodes: formStrings(formData, "languageCodes"),
      expertiseIds: formStrings(formData, "expertiseIds"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const start = parseDateOnly(parsed.data.startDate);
  const end = parseDateOnly(parsed.data.endDate);
  const deadline = parseDateOnly(parsed.data.applicationDeadline);
  if (!start || !end || !deadline) {
    return { error: t("error.invalidInput") };
  }
  if (start < todayUtc()) {
    return { fieldErrors: { startDate: t("error.pastDate") }, error: t("error.pastDate") };
  }

  const city = requestedCity;

  const validLanguages = await prisma.language.findMany({
    where: { code: { in: parsed.data.languageCodes }, isActive: true },
    select: { code: true },
  });
  if (validLanguages.length === 0) {
    return { fieldErrors: { languageCodes: t("error.required") }, error: t("error.required") };
  }
  const validExpertise = parsed.data.expertiseIds?.length
    ? await prisma.expertiseCategory.findMany({
        where: { id: { in: parsed.data.expertiseIds }, isActive: true },
        select: { id: true },
      })
    : [];

  const moderate = await requiresModeration();

  if (id) {
    const existing = await prisma.jobListing.findFirst({
      where: { id, agencyId: ctx.agencyId, deletedAt: null },
    });
    if (!existing) return { error: t("error.notFound") };
    if (!["DRAFT", "PAUSED", "PENDING_APPROVAL"].includes(existing.status)) {
      return { error: t("agency.listings.cannotEdit") };
    }

    await prisma.$transaction([
      prisma.jobListing.update({
        where: { id: existing.id },
        data: {
          title: parsed.data.title,
          countryCode: city.countryCode,
          cityId: city.id,
          startDate: start,
          endDate: end,
          groupSize: parsed.data.groupSize,
          guideType: parsed.data.guideType ?? null,
          dailyBudgetCents: parsed.data.dailyBudgetCents,
          description: parsed.data.description,
          requirements: parsed.data.requirements ?? null,
          applicationDeadline: deadline,
        },
      }),
      prisma.jobLanguage.deleteMany({ where: { listingId: existing.id } }),
      prisma.jobLanguage.createMany({
        data: validLanguages.map((language) => ({ listingId: existing.id, languageCode: language.code })),
        skipDuplicates: true,
      }),
      prisma.jobExpertise.deleteMany({ where: { listingId: existing.id } }),
      prisma.jobExpertise.createMany({
        data: validExpertise.map((category) => ({ listingId: existing.id, categoryId: category.id })),
        skipDuplicates: true,
      }),
    ]);

    await logAudit({
      actorId: ctx.user.id,
      action: "listing.updated",
      entityType: "JobListing",
      entityId: existing.id,
      metadata: { agencyId: ctx.agencyId },
    });

    revalidatePath(listingsPath(locale));
    revalidatePath(listingsPath(locale, `/${existing.id}`));
    return { ok: t("agency.listings.updated") };
  }

  const openCount = await prisma.jobListing.count({
    where: {
      agencyId: ctx.agencyId,
      deletedAt: null,
      status: { in: ["DRAFT", "PENDING_APPROVAL", "PUBLISHED", "PAUSED"] },
    },
  });
  const maxOpen = Number(await getSetting("listings.maxOpenPerAgency")) || 50;
  if (openCount >= maxOpen) return { error: t("error.rateLimited") };

  const publish = publishNow && !moderate;
  const status: ListingStatus = publishNow ? (moderate ? "PENDING_APPROVAL" : "PUBLISHED") : "DRAFT";

  const created = await prisma.jobListing.create({
    data: {
      agencyId: ctx.agencyId,
      createdById: ctx.user.id,
      title: parsed.data.title,
      slug: listingSlug(parsed.data.title),
      countryCode: city.countryCode,
      cityId: city.id,
      startDate: start,
      endDate: end,
      groupSize: parsed.data.groupSize,
      guideType: parsed.data.guideType ?? null,
      dailyBudgetCents: parsed.data.dailyBudgetCents,
      description: parsed.data.description,
      requirements: parsed.data.requirements ?? null,
      applicationDeadline: deadline,
      status,
      publishedAt: publish ? new Date() : null,
      publishedUntil: publish ? addDays(todayUtc(), parsed.data.durationDays) : null,
      languages: {
        create: validLanguages.map((language) => ({ languageCode: language.code })),
      },
      expertise: {
        create: validExpertise.map((category) => ({ categoryId: category.id })),
      },
    },
  });

  await logAudit({
    actorId: ctx.user.id,
    action: publish ? "listing.published" : "listing.created",
    entityType: "JobListing",
    entityId: created.id,
    metadata: { agencyId: ctx.agencyId, status } as Prisma.InputJsonValue,
  });

  revalidatePath(listingsPath(locale));
  redirect(listingsPath(locale, `/${created.id}?created=1`));
}

export async function setListingStatusAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OPERATIONS");

  const listingId = formString(formData, "listingId");
  const target = formString(formData, "target") as ListingStatus;
  const durationRaw = Number(formString(formData, "durationDays") || "14");
  const durationDays = [7, 14, 30].includes(durationRaw) ? durationRaw : 14;

  const listing = await prisma.jobListing.findFirst({
    where: { id: listingId, agencyId: ctx.agencyId, deletedAt: null },
  });
  if (!listing) return { error: t("error.notFound") };

  const moderate = await requiresModeration();

  if (target === "PUBLISHED" && listing.status === "PENDING_APPROVAL") {
    return { error: t("agency.listings.pendingApproval") };
  }

  if (!canTransition(LISTING_TRANSITIONS, listing.status, target)) {
    return { error: t("error.conflict") };
  }

  if (target === "PUBLISHED" && moderate) {
    await prisma.jobListing.update({
      where: { id: listing.id },
      data: { status: "PENDING_APPROVAL" },
    });
    await logAudit({
      actorId: ctx.user.id,
      action: "listing.submitted_for_approval",
      entityType: "JobListing",
      entityId: listing.id,
    });
    revalidatePath(listingsPath(locale, `/${listing.id}`));
    return { ok: t("agency.listings.savedAndPending") };
  }

  if (target === "PUBLISHED") {
    if (listing.applicationDeadline < todayUtc()) {
      return { error: t("agency.applications.deadlinePassed") };
    }
    await prisma.jobListing.update({
      where: { id: listing.id },
      data: {
        status: "PUBLISHED",
        publishedAt: listing.publishedAt ?? new Date(),
        publishedUntil: addDays(todayUtc(), durationDays),
        closedAt: null,
      },
    });
    await logAudit({
      actorId: ctx.user.id,
      action: "listing.published",
      entityType: "JobListing",
      entityId: listing.id,
      metadata: { durationDays },
    });
    revalidatePath(listingsPath(locale, `/${listing.id}`));
    revalidatePath(listingsPath(locale));
    return { ok: t("agency.listings.published") };
  }

  if (target === "PAUSED") {
    await prisma.jobListing.update({ where: { id: listing.id }, data: { status: "PAUSED" } });
    await logAudit({
      actorId: ctx.user.id,
      action: "listing.paused",
      entityType: "JobListing",
      entityId: listing.id,
    });
    revalidatePath(listingsPath(locale, `/${listing.id}`));
    revalidatePath(listingsPath(locale));
    return { ok: t("agency.listings.paused") };
  }

  if (target === "CLOSED") {
    await prisma.jobListing.update({
      where: { id: listing.id },
      data: { status: "CLOSED", closedAt: new Date() },
    });
    await logAudit({
      actorId: ctx.user.id,
      action: "listing.closed",
      entityType: "JobListing",
      entityId: listing.id,
    });
    revalidatePath(listingsPath(locale, `/${listing.id}`));
    revalidatePath(listingsPath(locale));
    return { ok: t("agency.listings.closed") };
  }

  return { error: t("error.invalidInput") };
}

async function performListingDelete(agencyId: string, actorId: string, listingId: string) {
  const listing = await prisma.jobListing.findFirst({
    where: { id: listingId, agencyId, deletedAt: null },
  });
  if (!listing) return { ok: false as const, reason: "not_found" as const };

  const [accepted, offers] = await Promise.all([
    prisma.application.count({ where: { listingId: listing.id, status: "ACCEPTED" } }),
    prisma.offer.count({ where: { listingId: listing.id } }),
  ]);
  if (accepted > 0 || offers > 0) return { ok: false as const, reason: "blocked" as const };
  if (listing.status === "PUBLISHED") return { ok: false as const, reason: "published" as const };

  await prisma.jobListing.update({
    where: { id: listing.id },
    data: { deletedAt: new Date(), status: "CLOSED", closedAt: new Date() },
  });
  await logAudit({
    actorId,
    action: "listing.deleted",
    entityType: "JobListing",
    entityId: listing.id,
    metadata: { agencyId },
  });
  return { ok: true as const };
}

export async function deleteListingAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OPERATIONS");
  const listingId = formString(formData, "listingId");

  const result = await performListingDelete(ctx.agencyId, ctx.user.id, listingId);
  if (!result.ok) {
    if (result.reason === "blocked") return { error: t("agency.listings.deleteBlocked") };
    if (result.reason === "published") return { error: t("agency.listings.pauseFirst") };
    return { error: t("error.notFound") };
  }

  revalidatePath(listingsPath(locale));
  redirect(listingsPath(locale));
}

/** Void variant used by a plain form with a confirmation dialog. */
export async function deleteListingFormAction(formData: FormData): Promise<void> {
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OPERATIONS");
  const listingId = formString(formData, "listingId");

  await performListingDelete(ctx.agencyId, ctx.user.id, listingId);
  revalidatePath(listingsPath(locale));
  redirect(listingsPath(locale));
}

export async function duplicateListingAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OPERATIONS");

  const listingId = formString(formData, "listingId");
  const listing = await prisma.jobListing.findFirst({
    where: { id: listingId, agencyId: ctx.agencyId, deletedAt: null },
    include: { languages: true, expertise: true },
  });
  if (!listing) return { error: t("error.notFound") };

  const copy = await prisma.jobListing.create({
    data: {
      agencyId: ctx.agencyId,
      createdById: ctx.user.id,
      title: `${listing.title} (copy)`.slice(0, 160),
      slug: listingSlug(listing.title),
      countryCode: listing.countryCode,
      cityId: listing.cityId,
      startDate: listing.startDate,
      endDate: listing.endDate,
      groupSize: listing.groupSize,
      guideType: listing.guideType,
      dailyBudgetCents: listing.dailyBudgetCents,
      description: listing.description,
      requirements: listing.requirements,
      applicationDeadline: listing.applicationDeadline,
      status: "DRAFT",
      languages: { create: listing.languages.map((language) => ({ languageCode: language.languageCode })) },
      expertise: { create: listing.expertise.map((category) => ({ categoryId: category.categoryId })) },
    },
  });
  await logAudit({
    actorId: ctx.user.id,
    action: "listing.duplicated",
    entityType: "JobListing",
    entityId: copy.id,
    metadata: { sourceId: listing.id },
  });
  revalidatePath(listingsPath(locale));
  redirect(listingsPath(locale, `/${copy.id}/edit`));
}

export async function decideApplicationAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OPERATIONS");

  const applicationId = formString(formData, "applicationId");
  const decision = formString(formData, "decision");
  const note = formString(formData, "decisionNote").trim().slice(0, 500);

  if (!["shortlist", "accept", "reject"].includes(decision)) {
    return { error: t("error.invalidInput") };
  }

  const application = await prisma.application.findFirst({
    where: { id: applicationId, listing: { agencyId: ctx.agencyId, deletedAt: null } },
    include: {
      listing: { select: { id: true, title: true, applicationDeadline: true } },
      guideProfile: { include: { user: { select: { id: true, locale: true } } } },
    },
  });
  if (!application) return { error: t("error.notFound") };

  const current = application.status;
  if (current === "WITHDRAWN") return { error: t("error.conflict") };
  if (current === "ACCEPTED" && decision !== "accept") {
    return { error: t("error.conflict") };
  }
  if (current === "REJECTED") return { error: t("error.conflict") };

  if (decision === "accept") {
    if (application.listing.applicationDeadline < todayUtc()) {
      return { error: t("agency.applications.deadlinePassed") };
    }
    const otherAccepted = await prisma.application.findFirst({
      where: {
        listingId: application.listing.id,
        status: "ACCEPTED",
        id: { not: application.id },
      },
    });
    if (otherAccepted) return { error: t("agency.applications.anotherAccepted") };
  }

  const nextStatus =
    decision === "accept" ? "ACCEPTED" : decision === "reject" ? "REJECTED" : "SHORTLISTED";

  await prisma.application.update({
    where: { id: application.id },
    data: {
      status: nextStatus,
      decisionNote: note || null,
      decidedAt: decision === "shortlist" ? null : new Date(),
    },
  });

  if (decision === "accept" || decision === "reject") {
    await notify({
      userId: application.guideProfile.userId,
      type: decision === "accept" ? "APPLICATION_ACCEPTED" : "APPLICATION_REJECTED",
      titleKey:
        decision === "accept" ? "notify.applicationAccepted.title" : "notify.applicationRejected.title",
      bodyKey:
        decision === "accept" ? "notify.applicationAccepted.body" : "notify.applicationRejected.body",
      params: { listing: application.listing.title },
      link: `/${application.guideProfile.user.locale}/dashboard/guide/applications`,
    });
  }

  await logAudit({
    actorId: ctx.user.id,
    action: `application.${decision}`,
    entityType: "Application",
    entityId: application.id,
    metadata: {
      agencyId: ctx.agencyId,
      listingId: application.listing.id,
      guideProfileId: application.guideProfileId,
    } as Prisma.InputJsonValue,
  });

  revalidatePath(listingsPath(locale, `/${application.listing.id}`));
  revalidatePath(`/${locale}/dashboard/agency/applications`);

  const message =
    decision === "accept"
      ? t("agency.applications.accepted")
      : decision === "reject"
        ? t("agency.applications.rejected")
        : t("agency.applications.shortlisted");
  return { ok: message };
}
