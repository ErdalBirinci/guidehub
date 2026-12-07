"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { AssignmentStatus, ListingStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { resolveLocale } from "@/lib/i18n";
import { requireAdmin } from "@/lib/auth/guards";
import { parseEuroToCents } from "@/lib/money";
import { parseDateOnly } from "@/lib/dates";
import { DEFAULT_SETTINGS, setSetting, type SettingKey } from "@/lib/settings";
import { assertTransition, ASSIGNMENT_TRANSITIONS, LISTING_TRANSITIONS } from "@/lib/domain/lifecycle";
import { assertSubscriptionAccountType } from "@/lib/domain/entitlements";
import { citySchema, countrySchema, expertiseSchema, languageSchema } from "@/lib/validation";
import {
  formString,
  translatorFrom,
  validate,
  type FormState,
} from "./helpers";

const DECISIONS = ["APPROVE", "REJECT", "REQUEST_INFO"] as const;
const BADGES = ["VERIFIED_PROFILE", "LICENSED_GUIDE", "LOCAL_EXPERT", "TOUR_LEADER"] as const;

async function loadAdmin(formData: FormData) {
  const locale = resolveLocale(formString(formData, "locale"));
  const t = translatorFrom(formData);
  const admin = await requireAdmin(locale);
  return { locale, t, admin };
}

function revalidateAdmin(locale: string) {
  revalidatePath(`/${locale}/dashboard/admin`, "layout");
}

/* ------------------------------------------------------------------ users */

export async function setUserStatusAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const userId = formString(formData, "userId");
  const suspend = formString(formData, "decision") === "SUSPEND";
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { error: t("error.notFound") };
  if (target.role === "ADMIN" && target.id === admin.id) {
    return { error: t("error.forbidden") };
  }
  if (target.role === "ADMIN" && suspend) {
    return { error: t("error.forbidden") };
  }

  await prisma.user.update({
    where: { id: userId },
    data: { status: suspend ? "SUSPENDED" : "ACTIVE" },
  });
  if (suspend) {
    await prisma.session.deleteMany({ where: { userId } });
  }
  await logAudit({
    actorId: admin.id,
    action: suspend ? "admin.user.suspend" : "admin.user.reactivate",
    entityType: "User",
    entityId: userId,
  });
  revalidateAdmin(locale);
  return { ok: suspend ? t("admin.users.suspended") : t("admin.users.reactivated") };
}

export async function deleteUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const userId = formString(formData, "userId");
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { error: t("error.notFound") };
  if (target.role === "ADMIN") return { error: t("error.forbidden") };

  await prisma.user.update({
    where: { id: userId },
    data: { status: "DELETED", deletedAt: new Date(), email: `deleted+${userId}@guidehub.invalid` },
  });
  await prisma.session.deleteMany({ where: { userId } });
  await prisma.guideProfile.updateMany({ where: { userId }, data: { isPublic: false, visibleInSearch: false } });
  await logAudit({ actorId: admin.id, action: "admin.user.soft_delete", entityType: "User", entityId: userId });
  revalidateAdmin(locale);
  return { ok: t("admin.users.deleted") };
}

/* -------------------------------------------------- guide verification */

export async function reviewGuideDocumentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const documentId = formString(formData, "documentId");
  const decision = formString(formData, "decision") as (typeof DECISIONS)[number];
  const notes = formString(formData, "notes").trim();
  const internalNotes = formString(formData, "internalNotes").trim();
  const badge = formString(formData, "badge") as (typeof BADGES)[number];
  const guideProfileId = formString(formData, "guideProfileId");

  if (!DECISIONS.includes(decision)) return { error: t("error.invalidInput") };
  if (decision !== "APPROVE" && notes.length < 5) {
    return { fieldErrors: { notes: t("admin.verification.requiresNote") }, error: t("admin.verification.requiresNote") };
  }
  if (decision === "APPROVE" && !BADGES.includes(badge)) {
    return { fieldErrors: { badge: t("error.required") }, error: t("error.required") };
  }
  if (decision === "APPROVE" && notes.length < 5) {
    return { fieldErrors: { notes: t("admin.verification.requiresNote") }, error: t("admin.verification.requiresNote") };
  }

  const document = await prisma.guideDocument.findUnique({
    where: { id: documentId },
    include: { guideProfile: { include: { user: true } } },
  });
  if (!document || document.guideProfileId !== guideProfileId) return { error: t("error.notFound") };

  const status =
    decision === "APPROVE" ? "APPROVED" : decision === "REJECT" ? "REJECTED" : "ADDITIONAL_INFO_REQUIRED";

  await prisma.$transaction(async (tx) => {
    await tx.guideDocument.update({
      where: { id: document.id },
      data: {
        status,
        reviewedAt: new Date(),
        reviewedById: admin.id,
        reviewNotes: notes || null,
        internalNotes: internalNotes || null,
      },
    });

    const approvedCount = await tx.guideDocument.count({
      where: { guideProfileId, status: "APPROVED", id: { not: document.id } },
    });
    const hasApproved = decision === "APPROVE" || approvedCount > 0;

    await tx.guideProfile.update({
      where: { id: guideProfileId },
      data: {
        verificationStatus:
          decision === "APPROVE"
            ? "APPROVED"
            : decision === "REJECT" && approvedCount === 0
              ? "REJECTED"
              : decision === "REQUEST_INFO"
                ? "ADDITIONAL_INFO_REQUIRED"
                : hasApproved
                  ? "APPROVED"
                  : "REJECTED",
        verifiedAt: decision === "APPROVE" ? new Date() : undefined,
        ...(decision === "APPROVE" ? { badges: { push: badge } } : {}),
      },
    });

    // A document already has a verification row from submission; reviewing it
    // updates that row instead of violating the unique documentId constraint.
    const verification = {
      status: (status === "APPROVED"
        ? "APPROVED"
        : status === "REJECTED"
          ? "REJECTED"
          : "ADDITIONAL_INFO_REQUIRED") as "APPROVED" | "REJECTED" | "ADDITIONAL_INFO_REQUIRED",
      badge: decision === "APPROVE" ? badge : null,
      reviewerId: admin.id,
      notes: notes || null,
    };
    await tx.guideVerification.upsert({
      where: { documentId: document.id },
      create: { guideProfileId, documentId: document.id, ...verification },
      update: verification,
    });
  });

  // Badges must stay unique per profile.
  if (decision === "APPROVE") {
    const profile = await prisma.guideProfile.findUnique({ where: { id: guideProfileId } });
    if (profile) {
      await prisma.guideProfile.update({
        where: { id: guideProfileId },
        data: { badges: [...new Set(profile.badges)] },
      });
    }
  }

  await notify({
    userId: document.guideProfile.userId,
    type:
      decision === "APPROVE"
        ? "GUIDE_VERIFICATION_APPROVED"
        : "GUIDE_VERIFICATION_REJECTED",
    titleKey:
      decision === "APPROVE"
        ? "notify.guideVerificationApproved.title"
        : "notify.guideVerificationRejected.title",
    bodyKey:
      decision === "APPROVE"
        ? "notify.guideVerificationApproved.body"
        : "notify.guideVerificationRejected.body",
    link: `/${locale}/dashboard/guide/verification`,
  });

  await logAudit({
    actorId: admin.id,
    action: `admin.guide_document.${status.toLowerCase()}`,
    entityType: "GuideDocument",
    entityId: document.id,
    metadata: { guideProfileId, badge: decision === "APPROVE" ? badge : null, notes },
  });

  revalidateAdmin(locale);
  return {
    ok:
      decision === "APPROVE"
        ? t("admin.verification.approved")
        : decision === "REJECT"
          ? t("admin.verification.rejected")
          : t("admin.verification.infoRequested"),
  };
}

/* -------------------------------------------------- agency verification */

export async function reviewAgencyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const agencyId = formString(formData, "agencyId");
  const decision = formString(formData, "decision") as "VERIFY" | "REJECT" | "SUSPEND";
  const notes = formString(formData, "notes").trim();

  const agency = await prisma.agency.findUnique({ where: { id: agencyId } });
  if (!agency) return { error: t("error.notFound") };
  if (!["VERIFY", "REJECT", "SUSPEND"].includes(decision)) return { error: t("error.invalidInput") };
  if (decision !== "VERIFY" && notes.length < 5) {
    return { fieldErrors: { notes: t("admin.verification.requiresNote") }, error: t("admin.verification.requiresNote") };
  }

  const status = decision === "VERIFY" ? "VERIFIED" : decision === "REJECT" ? "REJECTED" : "SUSPENDED";
  await prisma.agency.update({
    where: { id: agencyId },
    data: {
      verificationStatus: status,
      verifiedAt: decision === "VERIFY" ? new Date() : agency.verifiedAt,
    },
  });
  await prisma.agencyVerification.create({
    data: { agencyId, status, reviewerId: admin.id, notes: notes || null },
  });

  await notify({
    userId: agency.ownerUserId,
    type: status === "VERIFIED" ? "AGENCY_VERIFICATION_APPROVED" : "AGENCY_VERIFICATION_REJECTED",
    titleKey:
      status === "VERIFIED"
        ? "notify.agencyVerificationApproved.title"
        : "notify.agencyVerificationRejected.title",
    bodyKey:
      status === "VERIFIED"
        ? "notify.agencyVerificationApproved.body"
        : "notify.agencyVerificationRejected.body",
    link: `/${locale}/dashboard/agency/company`,
  });

  await logAudit({
    actorId: admin.id,
    action: `admin.agency.${status.toLowerCase()}`,
    entityType: "Agency",
    entityId: agencyId,
    metadata: { notes },
  });
  revalidateAdmin(locale);
  return {
    ok:
      status === "VERIFIED"
        ? t("admin.agencies.verified")
        : status === "REJECTED"
          ? t("admin.agencies.rejected")
          : t("admin.agencies.suspended"),
  };
}

/* ------------------------------------------------------------ listings */

export async function moderateListingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const listingId = formString(formData, "listingId");
  const action = formString(formData, "decision") as "APPROVE" | "PAUSE" | "CLOSE";
  const note = formString(formData, "note").trim();

  const listing = await prisma.jobListing.findUnique({ where: { id: listingId } });
  if (!listing) return { error: t("error.notFound") };

  const nextStatus: ListingStatus =
    action === "APPROVE" ? "PUBLISHED" : action === "PAUSE" ? "PAUSED" : "CLOSED";
  try {
    assertTransition(LISTING_TRANSITIONS, listing.status, nextStatus);
  } catch {
    return { error: t("error.conflict") };
  }

  const publishedUntil =
    action === "APPROVE" && (!listing.publishedUntil || listing.publishedUntil < new Date())
      ? new Date(Date.now() + 14 * 86_400_000)
      : listing.publishedUntil;

  await prisma.jobListing.update({
    where: { id: listingId },
    data: {
      status: nextStatus,
      publishedAt: action === "APPROVE" ? new Date() : listing.publishedAt,
      publishedUntil,
      closedAt: action === "CLOSE" ? new Date() : listing.closedAt,
      moderationNote: note || listing.moderationNote,
    },
  });

  await logAudit({
    actorId: admin.id,
    action: `admin.listing.${nextStatus.toLowerCase()}`,
    entityType: "JobListing",
    entityId: listingId,
    metadata: { note, previousStatus: listing.status },
  });
  revalidateAdmin(locale);
  return {
    ok:
      action === "APPROVE"
        ? t("admin.listings.approved")
        : action === "PAUSE"
          ? t("admin.listings.paused")
          : t("admin.listings.closed"),
  };
}

/* --------------------------------------------------------- assignments */

export async function resolveDisputeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const assignmentId = formString(formData, "assignmentId");
  const outcome = formString(formData, "outcome") as AssignmentStatus;
  const note = formString(formData, "note").trim();

  if (note.length < 5) return { fieldErrors: { note: t("admin.reports.resolutionRequired") }, error: t("admin.reports.resolutionRequired") };

  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { agency: { select: { ownerUserId: true } }, guideProfile: { select: { userId: true } } },
  });
  if (!assignment) return { error: t("error.notFound") };
  try {
    assertTransition(ASSIGNMENT_TRANSITIONS, assignment.status, outcome);
  } catch {
    return { error: t("error.conflict") };
  }

  await prisma.assignment.update({
    where: { id: assignmentId },
    data: {
      status: outcome,
      completedAt: outcome === "COMPLETED" ? new Date() : assignment.completedAt,
      cancelledAt: outcome === "CANCELLED" ? new Date() : assignment.cancelledAt,
      disputeReason: `${assignment.disputeReason ?? ""}\nResolution: ${note}`.trim(),
    },
  });

  for (const userId of [assignment.agency.ownerUserId, assignment.guideProfile.userId]) {
    await notify({
      userId,
      type: "SYSTEM",
      titleKey: "notify.system.title",
      bodyKey: "notify.system.body",
      link: `/${locale}/dashboard`,
    });
  }

  await logAudit({
    actorId: admin.id,
    action: "admin.assignment.dispute_resolved",
    entityType: "Assignment",
    entityId: assignmentId,
    metadata: { outcome, note },
  });
  revalidateAdmin(locale);
  return { ok: t("admin.assignments.resolved") };
}

/* ------------------------------------------------------------- reviews */

export async function moderateReviewAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const reviewId = formString(formData, "reviewId");
  const hide = formString(formData, "decision") === "HIDE";
  const review = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!review) return { error: t("error.notFound") };

  await prisma.review.update({ where: { id: reviewId }, data: { status: hide ? "HIDDEN" : "PUBLISHED" } });
  await logAudit({
    actorId: admin.id,
    action: hide ? "admin.review.hide" : "admin.review.restore",
    entityType: "Review",
    entityId: reviewId,
  });
  revalidateAdmin(locale);
  return { ok: hide ? t("admin.reviews.hidden") : t("admin.reviews.restored") };
}

/* ------------------------------------------------------------- reports */

export async function resolveReportAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const reportId = formString(formData, "reportId");
  const decision = formString(formData, "decision") as "REVIEWING" | "RESOLVED" | "DISMISSED";
  const resolution = formString(formData, "resolution").trim();

  if (!["REVIEWING", "RESOLVED", "DISMISSED"].includes(decision)) return { error: t("error.invalidInput") };
  if (decision !== "REVIEWING" && resolution.length < 5) {
    return { fieldErrors: { resolution: t("admin.reports.resolutionRequired") }, error: t("admin.reports.resolutionRequired") };
  }
  const report = await prisma.report.findUnique({ where: { id: reportId } });
  if (!report) return { error: t("error.notFound") };

  await prisma.report.update({
    where: { id: reportId },
    data: {
      status: decision,
      resolution: resolution || null,
      handledById: admin.id,
    },
  });
  await logAudit({
    actorId: admin.id,
    action: `admin.report.${decision.toLowerCase()}`,
    entityType: "Report",
    entityId: reportId,
    metadata: { resolution },
  });
  revalidateAdmin(locale);
  return { ok: decision === "DISMISSED" ? t("admin.reports.dismissed") : t("admin.reports.resolved") };
}

/* ------------------------------------------------------------ messages */

export async function moderateMessageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const messageId = formString(formData, "messageId");
  const decision = formString(formData, "decision");
  const message = await prisma.message.findUnique({ where: { id: messageId } });
  if (!message) return { error: t("error.notFound") };
  if (!["HIDE", "UNHIDE", "FLAG", "UNFLAG"].includes(decision)) {
    return { error: t("error.invalidInput") };
  }

  await prisma.message.update({
    where: { id: messageId },
    data:
      decision === "HIDE"
        ? { hiddenByAdmin: true, flagged: true }
        : decision === "UNHIDE"
          ? { hiddenByAdmin: false }
          : decision === "FLAG"
            ? { flagged: true }
            : { flagged: false },
  });
  await logAudit({
    actorId: admin.id,
    action: `admin.message.${decision.toLowerCase()}`,
    entityType: "Message",
    entityId: messageId,
  });
  revalidateAdmin(locale);
  return { ok: t("admin.messages.hidden") };
}

/* -------------------------------------------------------- subscriptions */

export async function changeSubscriptionPlanAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const subscriptionId = formString(formData, "subscriptionId");
  const planId = formString(formData, "planId");

  const subscription = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    include: { plan: true },
  });
  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
  if (!subscription || !plan) return { error: t("error.notFound") };

  const hasGuide = Boolean(await prisma.guideProfile.findUnique({ where: { userId: subscription.userId } }));
  const validType = assertSubscriptionAccountType({
    audience: plan.audience,
    hasGuideProfile: hasGuide,
    hasAgency: Boolean(subscription.agencyId),
  });
  if (!validType) return { error: t("error.conflict") };

  await prisma.$transaction(async (tx) => {
    await tx.subscription.update({ where: { id: subscriptionId }, data: { planId } });
    await tx.subscriptionEvent.create({
      data: {
        subscriptionId,
        type: "admin.plan_changed",
        provider: "manual",
        payload: { from: subscription.plan.code, to: plan.code, actorId: admin.id },
      },
    });
  });

  await logAudit({
    actorId: admin.id,
    action: "admin.subscription.plan_changed",
    entityType: "Subscription",
    entityId: subscriptionId,
    metadata: { from: subscription.plan.code, to: plan.code },
  });
  revalidateAdmin(locale);
  return { ok: t("admin.subscriptions.changed") };
}

export async function cancelSubscriptionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const subscriptionId = formString(formData, "subscriptionId");
  const subscription = await prisma.subscription.findUnique({ where: { id: subscriptionId } });
  if (!subscription) return { error: t("error.notFound") };

  await prisma.$transaction(async (tx) => {
    await tx.subscription.update({
      where: { id: subscriptionId },
      data: { status: "CANCELED", canceledAt: new Date(), cancelAtPeriodEnd: true },
    });
    await tx.subscriptionEvent.create({
      data: { subscriptionId, type: "admin.cancelled", provider: "manual", payload: { actorId: admin.id } },
    });
  });

  await notify({
    userId: subscription.userId,
    type: "SUBSCRIPTION_CANCELED",
    titleKey: "notify.subscriptionCanceled.title",
    bodyKey: "notify.subscriptionCanceled.body",
    params: { date: subscription.currentPeriodEnd.toISOString().slice(0, 10) },
    link: `/${locale}/notifications`,
  });

  await logAudit({
    actorId: admin.id,
    action: "admin.subscription.cancelled",
    entityType: "Subscription",
    entityId: subscriptionId,
  });
  revalidateAdmin(locale);
  return { ok: t("admin.subscriptions.cancelled") };
}

/* ---------------------------------------------------------- commissions */

export async function updateCommissionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const entryId = formString(formData, "entryId");
  const status = formString(formData, "status") as "PENDING" | "INVOICED" | "PAID" | "WAIVED";
  const reference = formString(formData, "invoiceReference").trim();
  const note = formString(formData, "note").trim();

  const entry = await prisma.commissionLedgerEntry.findUnique({ where: { id: entryId } });
  if (!entry) return { error: t("error.notFound") };
  if (entry.status === "PAID") return { error: t("error.conflict") };
  if (status === "PAID" && reference.length < 3) {
    return { fieldErrors: { invoiceReference: t("admin.commissions.reference") }, error: t("admin.commissions.reference") };
  }
  if (status === "PAID" && note.length < 5) {
    return { fieldErrors: { note: t("admin.commissions.note") }, error: t("admin.commissions.note") };
  }
  if (!["PENDING", "INVOICED", "PAID", "WAIVED"].includes(status)) {
    return { error: t("error.invalidInput") };
  }

  await prisma.$transaction(async (tx) => {
    await tx.commissionLedgerEntry.update({
      where: { id: entryId },
      data: {
        status,
        invoiceReference: reference || entry.invoiceReference,
        notes: note ? `${entry.notes ?? ""}\n${note}`.trim() : entry.notes,
      },
    });
    if (status === "PAID") {
      await tx.payment.create({
        data: {
          type: "COMMISSION",
          agencyId: entry.agencyId,
          amountCents: entry.commissionCents,
          currency: entry.currency,
          status: "SUCCEEDED",
          provider: "manual",
          providerRef: reference,
          description: `Commission payment for ledger entry ${entry.id}`,
          paidAt: new Date(),
        },
      });
    }
  });

  await logAudit({
    actorId: admin.id,
    action: `admin.commission.${status.toLowerCase()}`,
    entityType: "CommissionLedgerEntry",
    entityId: entryId,
    metadata: { reference, note },
  });
  revalidateAdmin(locale);
  return { ok: t("admin.commissions.statusUpdated") };
}

/* -------------------------------------------------------- destinations */

export async function createCountryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const parsed = validate(
    countrySchema,
    { code: formString(formData, "code"), nameEn: formString(formData, "nameEn"), nameTr: formString(formData, "nameTr") },
    t,
  );
  if (!parsed.success) return parsed.state;

  const existing = await prisma.country.findUnique({ where: { code: parsed.data.code } });
  if (existing) return { fieldErrors: { code: t("admin.destinations.countryExists") }, error: t("admin.destinations.countryExists") };

  await prisma.country.create({ data: parsed.data });
  await logAudit({
    actorId: admin.id,
    action: "admin.country.create",
    entityType: "Country",
    entityId: parsed.data.code,
  });
  revalidateAdmin(locale);
  return { ok: t("admin.destinations.created") };
}

export async function toggleCountryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const code = formString(formData, "code");
  const country = await prisma.country.findUnique({ where: { code } });
  if (!country) return { error: t("error.notFound") };
  await prisma.country.update({ where: { code }, data: { isActive: !country.isActive } });
  await logAudit({
    actorId: admin.id,
    action: country.isActive ? "admin.country.deactivate" : "admin.country.activate",
    entityType: "Country",
    entityId: code,
  });
  revalidateAdmin(locale);
  return { ok: t("admin.destinations.updated") };
}

export async function createCityAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const parsed = validate(
    citySchema,
    {
      countryCode: formString(formData, "countryCode"),
      nameEn: formString(formData, "nameEn"),
      nameTr: formString(formData, "nameTr"),
      slug: formString(formData, "slug"),
      aliases: formString(formData, "aliases"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const existing = await prisma.city.findUnique({
    where: { countryCode_slug: { countryCode: parsed.data.countryCode, slug: parsed.data.slug } },
  });
  if (existing) return { fieldErrors: { slug: t("admin.destinations.cityExists") }, error: t("admin.destinations.cityExists") };

  await prisma.city.create({
    data: {
      countryCode: parsed.data.countryCode,
      nameEn: parsed.data.nameEn,
      nameTr: parsed.data.nameTr,
      slug: parsed.data.slug,
      aliases: (parsed.data.aliases ?? "")
        .split(",")
        .map((alias) => alias.trim())
        .filter(Boolean),
    },
  });
  await logAudit({
    actorId: admin.id,
    action: "admin.city.create",
    entityType: "City",
    metadata: { slug: parsed.data.slug, countryCode: parsed.data.countryCode },
  });
  revalidateAdmin(locale);
  return { ok: t("admin.destinations.created") };
}

export async function toggleCityAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const id = formString(formData, "cityId");
  const city = await prisma.city.findUnique({ where: { id } });
  if (!city) return { error: t("error.notFound") };
  await prisma.city.update({ where: { id }, data: { isActive: !city.isActive } });
  await logAudit({
    actorId: admin.id,
    action: city.isActive ? "admin.city.deactivate" : "admin.city.activate",
    entityType: "City",
    entityId: id,
  });
  revalidateAdmin(locale);
  return { ok: t("admin.destinations.updated") };
}

/* ------------------------------------------------- languages / expertise */

export async function createLanguageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const parsed = validate(
    languageSchema,
    {
      code: formString(formData, "code"),
      nameNative: formString(formData, "nameNative"),
      nameEn: formString(formData, "nameEn"),
      nameTr: formString(formData, "nameTr"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;
  const existing = await prisma.language.findUnique({ where: { code: parsed.data.code } });
  if (existing) return { fieldErrors: { code: t("admin.languages.exists") }, error: t("admin.languages.exists") };

  await prisma.language.create({ data: parsed.data });
  await logAudit({ actorId: admin.id, action: "admin.language.create", entityType: "Language", entityId: parsed.data.code });
  revalidateAdmin(locale);
  return { ok: t("admin.languages.created") };
}

export async function toggleLanguageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const code = formString(formData, "code");
  const language = await prisma.language.findUnique({ where: { code } });
  if (!language) return { error: t("error.notFound") };
  await prisma.language.update({ where: { code }, data: { isActive: !language.isActive } });
  await logAudit({
    actorId: admin.id,
    action: language.isActive ? "admin.language.deactivate" : "admin.language.activate",
    entityType: "Language",
    entityId: code,
  });
  revalidateAdmin(locale);
  return { ok: t("admin.destinations.updated") };
}

export async function createExpertiseAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const parsed = validate(
    expertiseSchema,
    {
      slug: formString(formData, "slug"),
      nameEn: formString(formData, "nameEn"),
      nameTr: formString(formData, "nameTr"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;
  const existing = await prisma.expertiseCategory.findUnique({ where: { slug: parsed.data.slug } });
  if (existing) return { fieldErrors: { slug: t("admin.expertise.exists") }, error: t("admin.expertise.exists") };

  await prisma.expertiseCategory.create({ data: parsed.data });
  await logAudit({
    actorId: admin.id,
    action: "admin.expertise.create",
    entityType: "ExpertiseCategory",
    entityId: parsed.data.slug,
  });
  revalidateAdmin(locale);
  return { ok: t("admin.expertise.created") };
}

export async function toggleExpertiseAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const id = formString(formData, "categoryId");
  const category = await prisma.expertiseCategory.findUnique({ where: { id } });
  if (!category) return { error: t("error.notFound") };
  await prisma.expertiseCategory.update({ where: { id }, data: { isActive: !category.isActive } });
  await logAudit({
    actorId: admin.id,
    action: category.isActive ? "admin.expertise.deactivate" : "admin.expertise.activate",
    entityType: "ExpertiseCategory",
    entityId: id,
  });
  revalidateAdmin(locale);
  return { ok: t("admin.destinations.updated") };
}

/* ------------------------------------------------------------- settings */

const NUMBER_SETTINGS: SettingKey[] = [
  "commission.defaultRateBp",
  "commission.proRateBp",
  "billing.gracePeriodDays",
  "billing.vatRateBp",
  "listings.maxOpenPerAgency",
  "messaging.standardAgencyMonthlyLimit",
  "messaging.attachmentMaxMb",
  "promotion.first200.capacity",
  "promotion.first200.durationDays",
  "assignments.autoCompleteAfterDays",
  "search.pageSize",
  "auth.maxFailedLogins",
  "auth.lockoutMinutes",
];

const BOOLEAN_SETTINGS: SettingKey[] = [
  "listings.requireModeration",
  "guide.verificationRequiredForListing",
  "guide.featuredPlacementEnabled",
  "promotion.first200.enabled",
  "reviews.guideToAgencyEnabled",
  "matching.minResultsNotice",
];

export async function saveSettingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const key = formString(formData, "key") as SettingKey;
  const raw = formString(formData, "value").trim();

  if (!(key in DEFAULT_SETTINGS)) return { error: t("error.invalidInput") };

  let value: unknown;
  try {
    if (NUMBER_SETTINGS.includes(key)) {
      const numeric = Number(raw);
      if (!Number.isFinite(numeric) || numeric < 0) throw new Error("invalid");
      value = numeric;
    } else if (BOOLEAN_SETTINGS.includes(key)) {
      value = raw === "true" || raw === "on";
    } else {
      value = raw;
    }
    await setSetting(key, value as Prisma.InputJsonValue, admin.id);
  } catch {
    return { error: t("error.invalidInput") };
  }

  await logAudit({
    actorId: admin.id,
    action: "admin.setting.update",
    entityType: "PlatformSetting",
    entityId: key,
    metadata: { value: String(value) },
  });
  revalidateAdmin(locale);
  return { ok: t("admin.settings.saved") };
}

const weightsSchema = z.object({
  destination: z.coerce.number().min(0).max(100),
  language: z.coerce.number().min(0).max(100),
  availability: z.coerce.number().min(0).max(100),
  expertise: z.coerce.number().min(0).max(100),
  budget: z.coerce.number().min(0).max(100),
  verified: z.coerce.number().min(0).max(100),
  reputation: z.coerce.number().min(0).max(100),
});

export async function saveWeightsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const parsed = validate(
    weightsSchema,
    {
      destination: formString(formData, "destination"),
      language: formString(formData, "language"),
      availability: formString(formData, "availability"),
      expertise: formString(formData, "expertise"),
      budget: formString(formData, "budget"),
      verified: formString(formData, "verified"),
      reputation: formString(formData, "reputation"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;
  const sum = Object.values(parsed.data).reduce((a, b) => a + b, 0);
  if (sum <= 0) return { error: t("error.invalidInput") };

  await setSetting("matching.weights", parsed.data, admin.id);
  await logAudit({
    actorId: admin.id,
    action: "admin.setting.update_weights",
    entityType: "PlatformSetting",
    entityId: "matching.weights",
    metadata: parsed.data,
  });
  revalidateAdmin(locale);
  return { ok: t("admin.settings.saved") };
}

export async function savePlanAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const planId = formString(formData, "planId");
  const priceCents = parseEuroToCents(formString(formData, "priceEuro"));
  const limitRaw = formString(formData, "applicationLimit").trim();
  const commissionRaw = formString(formData, "commissionRateBp").trim();

  if (priceCents === null) return { fieldErrors: { priceEuro: t("error.outOfRange") }, error: t("error.outOfRange") };
  const applicationLimit = limitRaw === "" ? null : Number(limitRaw);
  if (applicationLimit !== null && (!Number.isInteger(applicationLimit) || applicationLimit < 0)) {
    return { fieldErrors: { applicationLimit: t("error.outOfRange") }, error: t("error.outOfRange") };
  }
  const commissionRateBp = commissionRaw === "" ? null : Number(commissionRaw);
  if (commissionRateBp !== null && (!Number.isInteger(commissionRateBp) || commissionRateBp < 0 || commissionRateBp > 10_000)) {
    return { fieldErrors: { commissionRateBp: t("error.outOfRange") }, error: t("error.outOfRange") };
  }

  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
  if (!plan) return { error: t("error.notFound") };

  await prisma.subscriptionPlan.update({
    where: { id: planId },
    data: { priceMonthlyCents: priceCents, applicationLimit, commissionRateBp },
  });
  await logAudit({
    actorId: admin.id,
    action: "admin.plan.update",
    entityType: "SubscriptionPlan",
    entityId: planId,
    metadata: { priceCents, applicationLimit, commissionRateBp, previous: { price: plan.priceMonthlyCents, applicationLimit: plan.applicationLimit, commissionRateBp: plan.commissionRateBp } },
  });
  revalidateAdmin(locale);
  return { ok: t("admin.settings.planSaved") };
}

export async function savePromotionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const capacity = Number(formString(formData, "capacity"));
  const durationDays = Number(formString(formData, "durationDays"));
  const startsAt = parseDateOnly(formString(formData, "startsAt"));
  const endsAt = parseDateOnly(formString(formData, "endsAt"));
  const planCode = formString(formData, "planCode");
  const isActive = formString(formData, "isActive") === "true";
  const terms = formString(formData, "terms").trim();

  if (!Number.isInteger(capacity) || capacity < 0) return { fieldErrors: { capacity: t("error.outOfRange") }, error: t("error.outOfRange") };
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3650) {
    return { fieldErrors: { durationDays: t("error.outOfRange") }, error: t("error.outOfRange") };
  }
  if (!startsAt || !endsAt || endsAt <= startsAt) return { fieldErrors: { endsAt: t("error.dateOrder") }, error: t("error.dateOrder") };
  const plan = await prisma.subscriptionPlan.findUnique({ where: { code: planCode } });
  if (!plan || plan.audience !== "GUIDE") return { fieldErrors: { planCode: t("error.invalidInput") }, error: t("error.invalidInput") };

  const promotion = await prisma.promotion.findUnique({ where: { code: "first200" } });
  if (!promotion) return { error: t("error.notFound") };
  if (capacity < promotion.claimedCount) {
    return { fieldErrors: { capacity: t("error.outOfRange") }, error: t("error.outOfRange") };
  }

  await prisma.promotion.update({
    where: { code: "first200" },
    data: { capacity, durationDays, startsAt, endsAt, planCode, isActive, name: promotion.name },
  });
  await setSetting("promotion.first200.capacity", capacity, admin.id);
  await setSetting("promotion.first200.enabled", isActive, admin.id);
  await setSetting("promotion.first200.planCode", planCode, admin.id);
  await setSetting("promotion.first200.durationDays", durationDays, admin.id);
  if (terms) await setSetting("promotion.first200.terms", terms, admin.id);

  await logAudit({
    actorId: admin.id,
    action: "admin.promotion.update",
    entityType: "Promotion",
    entityId: promotion.id,
    metadata: { capacity, durationDays, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), planCode, isActive },
  });
  revalidateAdmin(locale);
  return { ok: t("admin.promotions.saved") };
}

/* -------------------------------------------------------------- support */

export async function replySupportAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { locale, t, admin } = await loadAdmin(formData);
  const ticketId = formString(formData, "ticketId");
  const reply = formString(formData, "reply").trim();
  const close = formString(formData, "decision") === "CLOSE";
  if (reply.length < 5 && !close) return { fieldErrors: { reply: t("error.required") }, error: t("error.required") };

  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
  if (!ticket) return { error: t("error.notFound") };

  await prisma.supportTicket.update({
    where: { id: ticketId },
    data: {
      adminReply: reply || ticket.adminReply,
      status: close ? "CLOSED" : "PENDING",
    },
  });
  await logAudit({
    actorId: admin.id,
    action: close ? "admin.support.close" : "admin.support.reply",
    entityType: "SupportTicket",
    entityId: ticketId,
  });
  revalidateAdmin(locale);
  return { ok: close ? t("admin.support.closed") : t("admin.support.replied") };
}

/* -------------------------------------------------------------- helpers */
