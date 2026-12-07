"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { requireAuth, requireAgency, requireGuide } from "@/lib/auth/guards";
import { getConversationForUser } from "@/lib/queries/messaging";
import { resolveLocale } from "@/lib/i18n";
import { logAudit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { rateLimit } from "@/lib/rate-limit";
import { parseDateOnly, inclusiveDays, formatDateRange } from "@/lib/dates";
import { parseEuroToCents, totalForRange } from "@/lib/money";
import { computeCommission } from "@/lib/domain/commission";
import { resolveAgencyCommissionRate } from "@/lib/queries/billing";
import { canWriteReview, validateRatings } from "@/lib/domain/reviews";
import {
  offerIsActionable,
  canTransition,
  ASSIGNMENT_TRANSITIONS,
  BUSY_ASSIGNMENT_STATUSES,
} from "@/lib/domain/lifecycle";
import {
  formString,
  translatorFrom,
  type FormState,
} from "./helpers";

async function guideUserId(guideProfileId: string): Promise<string | null> {
  const profile = await prisma.guideProfile.findUnique({
    where: { id: guideProfileId },
    select: { userId: true },
  });
  return profile?.userId ?? null;
}

async function agencyOwnerId(agencyId: string): Promise<string | null> {
  const agency = await prisma.agency.findUnique({ where: { id: agencyId }, select: { ownerUserId: true } });
  return agency?.ownerUserId ?? null;
}

/* ------------------------------- Messaging ------------------------------- */

/** Agency starts (or reuses) a conversation with a guide. */
export async function startConversationAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "STAFF");
  const guideProfileId = formString(formData, "guideProfileId");
  const body = formString(formData, "body").trim();
  const listingId = formString(formData, "listingId") || null;

  if (!guideProfileId) return { error: t("error.notFound") };
  if (body.length < 10) return { fieldErrors: { body: t("error.required") }, error: t("error.required") };

  const guide = await prisma.guideProfile.findFirst({
    where: { id: guideProfileId, user: { status: "ACTIVE", deletedAt: null } },
    select: { id: true, displayName: true, userId: true },
  });
  if (!guide) return { error: t("error.notFound") };

  const limit = rateLimit(`message:${ctx.user.id}`, 40, 60_000);
  if (!limit.ok) return { error: t("error.rateLimited") };

  let conversation = await prisma.conversation.findFirst({
    where: { agencyId: ctx.agencyId, guideProfileId, status: { not: "BLOCKED" } },
    orderBy: { createdAt: "asc" },
  });

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        agencyId: ctx.agencyId,
        guideProfileId,
        listingId,
        participants: {
          create: [{ userId: ctx.user.id }, { userId: guide.userId }],
        },
      },
    });
  } else {
    await prisma.conversationParticipant.upsert({
      where: { conversationId_userId: { conversationId: conversation.id, userId: ctx.user.id } },
      create: { conversationId: conversation.id, userId: ctx.user.id },
      update: {},
    });
  }

  await prisma.message.create({
    data: { conversationId: conversation.id, senderId: ctx.user.id, body },
  });
  await prisma.conversation.update({ where: { id: conversation.id }, data: { lastMessageAt: new Date() } });

  await notify({
    userId: guide.userId,
    type: "NEW_MESSAGE",
    titleKey: "notify.newMessage.title",
    bodyKey: "notify.newMessage.body",
    params: { name: ctx.agencyName },
    link: `/${locale}/dashboard/guide/messages?c=${conversation.id}`,
  });
  await logAudit({ actorId: ctx.user.id, action: "message.sent", entityType: "Conversation", entityId: conversation.id });

  revalidatePath(`/${locale}/dashboard`);
  redirect(`/${locale}/dashboard/agency/messages?c=${conversation.id}`);
}

export async function sendMessageAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireAuth(locale);
  const conversationId = formString(formData, "conversationId");
  const body = formString(formData, "body").trim();
  if (body.length < 1) return { fieldErrors: { body: t("error.required") }, error: t("error.required") };
  if (body.length > 4000) return { error: t("error.outOfRange") };

  const conversation = await getConversationForUser(conversationId, user.id);
  if (!conversation) return { error: t("error.forbidden") };
  if (conversation.status === "BLOCKED") return { error: t("error.forbidden") };

  const limit = rateLimit(`message:${user.id}`, 40, 60_000);
  if (!limit.ok) return { error: t("error.rateLimited") };

  await prisma.message.create({
    data: { conversationId, senderId: user.id, body },
  });
  await prisma.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: new Date() } });
  await prisma.conversationParticipant.upsert({
    where: { conversationId_userId: { conversationId, userId: user.id } },
    create: { conversationId, userId: user.id },
    update: {},
  });

  const recipient = conversation.guideProfile.userId === user.id
    ? await agencyOwnerId(conversation.agencyId)
    : conversation.guideProfile.userId;

  if (recipient) {
    await notify({
      userId: recipient,
      type: "NEW_MESSAGE",
      titleKey: "notify.newMessage.title",
      bodyKey: "notify.newMessage.body",
      params: { name: user.fullName },
      link:
        conversation.guideProfile.userId === user.id
          ? `/${locale}/dashboard/agency/messages?c=${conversationId}`
          : `/${locale}/dashboard/guide/messages?c=${conversationId}`,
    });
  }

  revalidatePath(`/${locale}/dashboard/guide/messages`);
  revalidatePath(`/${locale}/dashboard/agency/messages`);
  revalidatePath(`/${locale}/dashboard`);
  return { ok: t("toast.sent") };
}

export async function markConversationReadAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const conversationId = formString(formData, "conversationId");
  const conversation = await getConversationForUser(conversationId, user.id);
  if (!conversation) return;
  await prisma.message.updateMany({
    where: { conversationId, senderId: { not: user.id }, readAt: null },
    data: { readAt: new Date() },
  });
  await prisma.conversationParticipant.upsert({
    where: { conversationId_userId: { conversationId, userId: user.id } },
    create: { conversationId, userId: user.id, lastReadAt: new Date() },
    update: { lastReadAt: new Date() },
  });
  const locale = resolveLocale(formString(formData, "locale"));
  revalidatePath(`/${locale}/dashboard/guide/messages`);
  revalidatePath(`/${locale}/dashboard/agency/messages`);
}

export async function blockConversationAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireAuth(locale);
  const conversationId = formString(formData, "conversationId");
  const conversation = await getConversationForUser(conversationId, user.id);
  if (!conversation) return { error: t("error.forbidden") };
  await prisma.conversation.update({ where: { id: conversationId }, data: { status: "BLOCKED" } });
  await logAudit({ actorId: user.id, action: "conversation.blocked", entityType: "Conversation", entityId: conversationId });
  return { ok: t("toast.saved") };
}

export async function blockConversationFormAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const conversationId = formString(formData, "conversationId");
  const conversation = await getConversationForUser(conversationId, user.id);
  if (!conversation) return;
  await prisma.conversation.update({ where: { id: conversationId }, data: { status: "BLOCKED" } });
  await logAudit({ actorId: user.id, action: "conversation.blocked", entityType: "Conversation", entityId: conversationId });
}

export async function reportContentAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireAuth(locale);
  const targetType = formString(formData, "targetType");
  const targetId = formString(formData, "targetId");
  const reason = formString(formData, "reason").trim();
  const details = formString(formData, "details").trim();

  const allowed = ["USER", "GUIDE_PROFILE", "AGENCY", "LISTING", "MESSAGE", "REVIEW"] as const;
  if (!allowed.includes(targetType as (typeof allowed)[number]) || !targetId) {
    return { error: t("error.invalidInput") };
  }
  if (reason.length < 3) return { fieldErrors: { reason: t("error.required") }, error: t("error.required") };

  await prisma.report.create({
    data: {
      reporterId: user.id,
      targetType: targetType as (typeof allowed)[number],
      targetId,
      reason: reason.slice(0, 200),
      details: details.slice(0, 2000) || null,
    },
  });
  await logAudit({ actorId: user.id, action: "report.created", entityType: targetType, entityId: targetId });
  return { ok: t("toast.sent") };
}

/* --------------------------------- Offers -------------------------------- */

export async function createOfferAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OPERATIONS");

  const guideProfileId = formString(formData, "guideProfileId");
  const applicationId = formString(formData, "applicationId") || null;
  const listingId = formString(formData, "listingId") || null;
  const cityId = formString(formData, "destinationCityId");
  const startDate = parseDateOnly(formString(formData, "startDate"));
  const endDate = parseDateOnly(formString(formData, "endDate"));
  const expiresAt = parseDateOnly(formString(formData, "expiresAt"));
  const dailyRateCents = parseEuroToCents(formString(formData, "dailyRate"));
  const serviceDescription = formString(formData, "serviceDescription").trim();
  const conditions = formString(formData, "conditions").trim();
  const send = formString(formData, "intent") === "send";

  if (!guideProfileId || !cityId || !startDate || !endDate || !expiresAt || !dailyRateCents) {
    return { error: t("error.invalidInput") };
  }
  if (endDate < startDate) return { fieldErrors: { endDate: t("error.dateOrder") }, error: t("error.dateOrder") };
  if (serviceDescription.length < 20) {
    return { fieldErrors: { serviceDescription: t("error.required") }, error: t("error.required") };
  }

  const guide = await prisma.guideProfile.findFirst({
    where: { id: guideProfileId, user: { status: "ACTIVE", deletedAt: null } },
    include: { user: true },
  });
  if (!guide) return { error: t("error.notFound") };

  if (applicationId) {
    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: { listing: true },
    });
    if (!application || application.listing.agencyId !== ctx.agencyId) {
      return { error: t("error.forbidden") };
    }
  }

  const days = inclusiveDays(startDate, endDate);
  const total = totalForRange(dailyRateCents, days);

  const offer = await prisma.offer.create({
    data: {
      agencyId: ctx.agencyId,
      guideProfileId,
      listingId,
      applicationId,
      createdById: ctx.user.id,
      destinationCityId: cityId,
      startDate,
      endDate,
      dailyRateCents,
      totalAmountCents: total,
      serviceDescription,
      conditions: conditions || null,
      expiresAt: new Date(expiresAt.getTime() + 86_400_000 - 1),
      status: send ? "SENT" : "DRAFT",
      sentAt: send ? new Date() : null,
    },
  });

  await logAudit({
    actorId: ctx.user.id,
    action: send ? "offer.sent" : "offer.drafted",
    entityType: "Offer",
    entityId: offer.id,
    metadata: { total, days, rateBp: null },
  });

  if (send) {
    await notify({
      userId: guide.userId,
      type: "NEW_OFFER",
      titleKey: "notify.newOffer.title",
      bodyKey: "notify.newOffer.body",
      params: {
        agency: ctx.agencyName,
        dates: formatDateRange(startDate, endDate, guide.user.locale),
      },
      link: `/${locale}/dashboard/guide/offers`,
    });
  }

  revalidatePath(`/${locale}/dashboard/agency/offers`);
  revalidatePath(`/${locale}/dashboard/guide/offers`);
  redirect(`/${locale}/dashboard/agency/offers`);
}

export async function withdrawOfferAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OPERATIONS");
  const offerId = formString(formData, "offerId");
  const offer = await prisma.offer.findUnique({ where: { id: offerId } });
  if (!offer || offer.agencyId !== ctx.agencyId) return { error: t("error.forbidden") };
  if (offer.status !== "DRAFT" && offer.status !== "SENT" && offer.status !== "VIEWED") {
    return { error: t("error.forbidden") };
  }
  await prisma.offer.update({ where: { id: offerId }, data: { status: "WITHDRAWN" } });
  await logAudit({ actorId: ctx.user.id, action: "offer.withdrawn", entityType: "Offer", entityId: offerId });
  revalidatePath(`/${locale}/dashboard/agency/offers`);
  return { ok: t("agency.offers.withdrawn") };
}

/* ------------------------------ Assignments ------------------------------ */

export async function respondToOfferAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);
  const offerId = formString(formData, "offerId");
  const decision = formString(formData, "decision");
  const reason = formString(formData, "reason").trim();

  const offer = await prisma.offer.findUnique({
    where: { id: offerId },
    include: { guideProfile: true, agency: true, listing: true },
  });
  if (!offer || offer.guideProfileId !== user.guideProfileId) {
    return { error: t("error.forbidden") };
  }
  if (!offerIsActionable(offer.status, offer.expiresAt)) {
    return { error: t("guide.offers.expiredNotice") };
  }
  if (decision !== "accept" && decision !== "decline") {
    return { error: t("error.invalidInput") };
  }

  if (decision === "decline") {
    await prisma.$transaction([
      prisma.offer.update({
        where: { id: offerId },
        data: { status: "REJECTED", respondedAt: new Date(), declineReason: reason || null },
      }),
      prisma.application.updateMany({
        where: { id: offer.applicationId ?? "__none__" },
        data: { status: "REJECTED", decidedAt: new Date(), decisionNote: reason || null },
      }),
    ]);
    await logAudit({ actorId: user.id, action: "offer.declined", entityType: "Offer", entityId: offerId });
    if (offer.createdById || (await agencyOwnerId(offer.agencyId))) {
      await notify({
        userId: offer.createdById ?? (await agencyOwnerId(offer.agencyId))!,
        type: "OFFER_REJECTED",
        titleKey: "notify.offerRejected.title",
        bodyKey: "notify.offerRejected.body",
        params: {
          guide: offer.guideProfile.displayName,
          dates: formatDateRange(offer.startDate, offer.endDate, "en"),
        },
        link: `/${locale}/dashboard/agency/offers`,
      });
    }
    revalidatePath(`/${locale}/dashboard/guide/offers`);
    return { ok: t("guide.offers.declined") };
  }

  // Acceptance: lock the guide's calendar, then confirm atomically.
  try {
    const assignment = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`guide-calendar:${offer.guideProfileId}`}))`;

      const conflicts = await tx.assignment.findMany({
        where: {
          guideProfileId: offer.guideProfileId,
          status: { in: BUSY_ASSIGNMENT_STATUSES },
          startDate: { lte: offer.endDate },
          endDate: { gte: offer.startDate },
        },
        select: { startDate: true, endDate: true },
      });
      if (conflicts.length > 0) throw new Error("CONFLICT");

      const current = await tx.offer.findUnique({ where: { id: offerId } });
      if (!current || !offerIsActionable(current.status, current.expiresAt)) throw new Error("EXPIRED");

      await tx.offer.update({
        where: { id: offerId },
        data: { status: "ACCEPTED", respondedAt: new Date() },
      });

      const created = await tx.assignment.create({
        data: {
          offerId,
          agencyId: offer.agencyId,
          guideProfileId: offer.guideProfileId,
          startDate: offer.startDate,
          endDate: offer.endDate,
          dailyRateCents: offer.dailyRateCents,
          totalAmountCents: offer.totalAmountCents,
          status: "CONFIRMED",
          acceptedAt: new Date(),
          confirmedAt: new Date(),
        },
      });

      if (offer.applicationId) {
        await tx.application.update({
          where: { id: offer.applicationId },
          data: { status: "ACCEPTED", decidedAt: new Date() },
        });
      }

      return created;
    });

    const rate = await resolveAgencyCommissionRate(offer.agencyId);
    const commission = computeCommission({
      grossAmountCents: assignment.totalAmountCents,
      rateBp: rate.rateBp,
    });
    await prisma.commissionLedgerEntry.create({
      data: {
        assignmentId: assignment.id,
        agencyId: offer.agencyId,
        grossAmountCents: commission.grossAmountCents,
        baseAmountCents: commission.baseAmountCents,
        rateBp: commission.rateBp,
        commissionCents: commission.commissionCents,
        agencyPlanCode: rate.planCode,
        status: "PENDING",
        notes: "Recorded when the assignment was confirmed. Collection method is configurable.",
      },
    });

    await logAudit({
      actorId: user.id,
      action: "assignment.confirmed",
      entityType: "Assignment",
      entityId: assignment.id,
      metadata: { offerId, commissionCents: commission.commissionCents, rateBp: commission.rateBp },
    });

    const agencyUser = offer.createdById ?? (await agencyOwnerId(offer.agencyId));
    if (agencyUser) {
      await notify({
        userId: agencyUser,
        type: "OFFER_ACCEPTED",
        titleKey: "notify.offerAccepted.title",
        bodyKey: "notify.offerAccepted.body",
        params: {
          guide: offer.guideProfile.displayName,
          dates: formatDateRange(offer.startDate, offer.endDate, "en"),
        },
        link: `/${locale}/dashboard/agency/assignments`,
      });
    }
    await notify({
      userId: user.id,
      type: "ASSIGNMENT_CONFIRMED",
      titleKey: "notify.assignmentConfirmed.title",
      bodyKey: "notify.assignmentConfirmed.body",
      params: { dates: formatDateRange(offer.startDate, offer.endDate, locale) },
      link: `/${locale}/dashboard/guide/assignments`,
    });

    revalidatePath(`/${locale}/dashboard/guide/offers`);
    revalidatePath(`/${locale}/dashboard/guide/assignments`);
    revalidatePath(`/${locale}/dashboard/agency/assignments`);
    return { ok: t("guide.offers.accepted") };
  } catch (error) {
    if (error instanceof Error && error.message === "CONFLICT") {
      return { error: t("guide.offers.conflict") };
    }
    if (error instanceof Error && error.message === "EXPIRED") {
      return { error: t("guide.offers.expiredNotice") };
    }
    console.error("offer_accept_failed", error);
    return { error: t("error.server") };
  }
}

async function loadAssignmentForActor(assignmentId: string, userId: string) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { guideProfile: { include: { user: true } }, agency: true, offer: true },
  });
  if (!assignment) return null;
  const isGuide = assignment.guideProfile.userId === userId;
  const membership = await prisma.agencyMember.findUnique({
    where: { agencyId_userId: { agencyId: assignment.agencyId, userId } },
  });
  if (!isGuide && !membership) return null;
  return { assignment, isGuide, membership };
}

export async function cancelAssignmentAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireAuth(locale);
  const assignmentId = formString(formData, "assignmentId");
  const reason = formString(formData, "reason").trim();
  const loaded = await loadAssignmentForActor(assignmentId, user.id);
  if (!loaded) return { error: t("error.forbidden") };
  const { assignment } = loaded;

  if (assignment.status === "COMPLETED" || assignment.status === "CANCELLED") {
    return { error: t("error.forbidden") };
  }
  if (assignment.offer.status === "ACCEPTED" && assignment.status === "CONFIRMED" && !reason) {
    return { fieldErrors: { reason: t("error.required") }, error: t("error.required") };
  }

  await prisma.$transaction([
    prisma.assignment.update({
      where: { id: assignmentId },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancellationReason: reason || null },
    }),
    prisma.commissionLedgerEntry.updateMany({
      where: { assignmentId, status: "PENDING" },
      data: { status: "WAIVED", notes: "Assignment cancelled before invoicing." },
    }),
  ]);

  await logAudit({
    actorId: user.id,
    action: "assignment.cancelled",
    entityType: "Assignment",
    entityId: assignmentId,
    metadata: { reason },
  });

  const counterpart = loaded.isGuide
    ? await agencyOwnerId(assignment.agencyId)
    : assignment.guideProfile.userId;
  if (counterpart) {
    await notify({
      userId: counterpart,
      type: "ASSIGNMENT_CANCELLED",
      titleKey: "notify.assignmentCancelled.title",
      bodyKey: "notify.assignmentCancelled.body",
      params: { dates: formatDateRange(assignment.startDate, assignment.endDate, locale) },
      link: loaded.isGuide
        ? `/${locale}/dashboard/agency/assignments`
        : `/${locale}/dashboard/guide/assignments`,
    });
  }

  revalidatePath(`/${locale}/dashboard/guide/assignments`);
  revalidatePath(`/${locale}/dashboard/agency/assignments`);
  return { ok: t("guide.assignments.cancelled") };
}

export async function completeAssignmentAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireAuth(locale);
  const assignmentId = formString(formData, "assignmentId");
  const loaded = await loadAssignmentForActor(assignmentId, user.id);
  if (!loaded) return { error: t("error.forbidden") };
  const { assignment } = loaded;

  if (!["CONFIRMED", "IN_PROGRESS"].includes(assignment.status)) {
    return { error: t("error.forbidden") };
  }

  await prisma.assignment.update({
    where: { id: assignmentId },
    data: { status: "COMPLETED", completedAt: new Date() },
  });
  await logAudit({ actorId: user.id, action: "assignment.completed", entityType: "Assignment", entityId: assignmentId });

  const counterpart = loaded.isGuide
    ? await agencyOwnerId(assignment.agencyId)
    : assignment.guideProfile.userId;
  if (counterpart) {
    await notify({
      userId: counterpart,
      type: "REVIEW_REQUEST",
      titleKey: "notify.reviewRequest.title",
      bodyKey: "notify.reviewRequest.body",
      link: loaded.isGuide
        ? `/${locale}/dashboard/agency/assignments`
        : `/${locale}/dashboard/guide/assignments`,
    });
  }

  revalidatePath(`/${locale}/dashboard/guide/assignments`);
  revalidatePath(`/${locale}/dashboard/agency/assignments`);
  return { ok: t("guide.assignments.completed") };
}

export async function disputeAssignmentAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireAuth(locale);
  const assignmentId = formString(formData, "assignmentId");
  const reason = formString(formData, "reason").trim();
  if (reason.length < 10) return { fieldErrors: { reason: t("error.required") }, error: t("error.required") };

  const loaded = await loadAssignmentForActor(assignmentId, user.id);
  if (!loaded) return { error: t("error.forbidden") };
  if (!canTransition(ASSIGNMENT_TRANSITIONS, loaded.assignment.status, "DISPUTED")) {
    return { error: t("error.forbidden") };
  }

  await prisma.assignment.update({
    where: { id: assignmentId },
    data: { status: "DISPUTED", disputedAt: new Date(), disputeReason: reason },
  });
  await logAudit({ actorId: user.id, action: "assignment.disputed", entityType: "Assignment", entityId: assignmentId, metadata: { reason } });
  revalidatePath(`/${locale}/dashboard/guide/assignments`);
  revalidatePath(`/${locale}/dashboard/agency/assignments`);
  return { ok: t("guide.assignments.disputed") };
}

/* --------------------------------- Reviews -------------------------------- */

export async function createReviewAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireAuth(locale);
  const assignmentId = formString(formData, "assignmentId");

  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { guideProfile: { include: { user: true } }, agency: true, reviews: true },
  });
  if (!assignment) return { error: t("error.notFound") };

  const asGuide = assignment.guideProfile.userId === user.id;
  const membership = await prisma.agencyMember.findUnique({
    where: { agencyId_userId: { agencyId: assignment.agencyId, userId: user.id } },
  });
  if (!asGuide && !membership) return { error: t("error.forbidden") };

  const direction = asGuide ? "GUIDE_TO_AGENCY" : "AGENCY_TO_GUIDE";
  if (direction === "GUIDE_TO_AGENCY") {
    const settings = await prisma.platformSetting.findUnique({ where: { key: "reviews.guideToAgencyEnabled" } });
    if (settings && settings.value === false) return { error: t("error.forbidden") };
  }

  const existing = assignment.reviews.find((review) => review.direction === direction);
  const eligibility = canWriteReview({
    assignmentStatus: assignment.status,
    assignmentAgencyId: assignment.agencyId,
    assignmentGuideProfileId: assignment.guideProfileId,
    direction,
    actorAgencyId: membership ? assignment.agencyId : null,
    actorGuideProfileId: asGuide ? assignment.guideProfileId : null,
    hasExistingReview: Boolean(existing),
  });
  if (!eligibility.allowed) {
    return {
      error:
        eligibility.reason === "duplicate"
          ? t("agency.reviews.already")
          : eligibility.reason === "not_completed"
            ? t("agency.reviews.eligibility")
            : t("error.forbidden"),
    };
  }

  const ratings = {
    professionalism: Number(formString(formData, "professionalism")),
    punctuality: Number(formString(formData, "punctuality")),
    communication: Number(formString(formData, "communication")),
    languageSkill: Number(formString(formData, "languageSkill")),
    localKnowledge: Number(formString(formData, "localKnowledge")),
    overall: Number(formString(formData, "overall")),
  };
  const problems = validateRatings(ratings);
  if (problems.length > 0) return { error: t("error.invalidInput") };

  const comment = formString(formData, "comment").trim();

  await prisma.review.create({
    data: {
      assignmentId,
      direction,
      authorId: user.id,
      guideProfileId: direction === "AGENCY_TO_GUIDE" ? assignment.guideProfileId : null,
      agencyId: direction === "GUIDE_TO_AGENCY" ? assignment.agencyId : null,
      ...ratings,
      comment: comment || null,
    },
  });

  await logAudit({ actorId: user.id, action: "review.created", entityType: "Assignment", entityId: assignmentId, metadata: { direction } });

  const subjectUserId =
    direction === "AGENCY_TO_GUIDE" ? assignment.guideProfile.userId : assignment.agency.ownerUserId;
  await notify({
    userId: subjectUserId,
    type: "REVIEW_RECEIVED",
    titleKey: "notify.reviewReceived.title",
    bodyKey: "notify.reviewReceived.body",
    params: { rating: ratings.overall },
    link:
      direction === "AGENCY_TO_GUIDE"
        ? `/${locale}/dashboard/guide/reviews`
        : `/${locale}/dashboard/agency/reviews`,
  });

  revalidatePath(`/${locale}/dashboard/guide/reviews`);
  revalidatePath(`/${locale}/dashboard/agency/reviews`);
  revalidatePath(`/${locale}/dashboard/guide/assignments`);
  revalidatePath(`/${locale}/dashboard/agency/assignments`);
  return { ok: t("agency.reviews.submitted") };
}

/* ------------------------------ Saved search ----------------------------- */

export async function saveSearchAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireAuth(locale);
  const name = formString(formData, "name").trim();
  const query = formString(formData, "query");
  if (!name) return { fieldErrors: { name: t("error.required") }, error: t("error.required") };

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(query) as Record<string, unknown>;
  } catch {
    parsed = {};
  }

  const count = await prisma.savedSearch.count({ where: { userId: user.id } });
  if (count >= 20) return { error: t("error.outOfRange") };

  await prisma.savedSearch.create({
    data: { userId: user.id, audience: user.role === "GUIDE" ? "GUIDE" : "AGENCY", name: name.slice(0, 80), query: parsed as Prisma.InputJsonValue },
  });
  revalidatePath(`/${locale}/dashboard/agency/discover`);
  revalidatePath(`/${locale}/guides`);
  return { ok: t("search.saved") };
}

/* ----------------------------- Notifications ---------------------------- */

export async function markNotificationsReadAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  const locale = resolveLocale(formString(formData, "locale"));
  revalidatePath(`/${locale}/notifications`);
  redirect(`/${locale}/notifications`);
}

export async function updateNotificationPreferencesAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireAuth(locale);
  const emailEnabled = formString(formData, "emailEnabled") === "on";
  const marketingOptIn = formString(formData, "marketingOptIn") === "on";

  await prisma.notificationPreference.upsert({
    where: { userId: user.id },
    create: { userId: user.id, emailEnabled, marketingOptIn },
    update: { emailEnabled, marketingOptIn },
  });
  await logAudit({ actorId: user.id, action: "notification.preferences_updated", entityType: "User", entityId: user.id });
  revalidatePath(`/${locale}/account`);
  return { ok: t("toast.saved") };
}

export async function requestDataExportAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireAuth(locale);
  await logAudit({ actorId: user.id, action: "gdpr.export_requested", entityType: "User", entityId: user.id });
  revalidatePath(`/${locale}/account`);
  return { ok: t("account.exportRequested") };
}

export async function requestAccountDeletionAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireAuth(locale);
  const confirmation = formString(formData, "confirmation").trim();
  if (confirmation !== "DELETE") {
    return { fieldErrors: { confirmation: t("account.deleteConfirm") }, error: t("account.deleteConfirm") };
  }
  await prisma.supportTicket.create({
    data: {
      userId: user.id,
      name: user.fullName,
      email: user.email,
      subject: "Account deletion request",
      message: `Account deletion requested in-app on ${new Date().toISOString()}. Requires administrator review for legal retention.`,
      status: "OPEN",
      priority: "high",
    },
  });
  await logAudit({ actorId: user.id, action: "gdpr.deletion_requested", entityType: "User", entityId: user.id });
  return { ok: t("account.deleted") };
}
