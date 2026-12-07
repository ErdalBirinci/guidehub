"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { resolveLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { logAudit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { storeUpload, UploadError } from "@/lib/files";
import { getAgencyBilling } from "@/lib/queries/billing";
import { rateLimit } from "@/lib/rate-limit";
import { startOfBillingMonth } from "@/lib/domain/entitlements";
import { formatDate } from "@/lib/dates";
import { teamMemberSchema, companyProfileSchema } from "@/lib/validation";
import {
  formString,
  formStrings,
  formBool,
  safeNextPath,
  translatorFrom,
  validate,
  type FormState,
} from "./helpers";

const MEMBER_ROLES = ["ADMIN", "OPERATIONS", "BOOKING", "STAFF"] as const;

function agencyPath(locale: string, suffix = ""): string {
  return `/${locale}/dashboard/agency${suffix}`;
}

/* --------------------------------------------------------------------------
 * Favourites
 * ------------------------------------------------------------------------ */

export async function toggleFavoriteAction(formData: FormData): Promise<void> {
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale);
  const guideProfileId = formString(formData, "guideProfileId");
  const destination = safeNextPath(formString(formData, "returnTo"), agencyPath(locale, "/discover"));

  if (!guideProfileId) redirect(destination);

  const guide = await prisma.guideProfile.findFirst({
    where: { id: guideProfileId, isPublic: true, user: { status: "ACTIVE", deletedAt: null } },
    select: { id: true },
  });
  if (!guide) redirect(destination);

  const existing = await prisma.favorite.findUnique({
    where: { agencyId_guideProfileId: { agencyId: ctx.agencyId, guideProfileId } },
  });

  if (existing) {
    await prisma.favorite.delete({ where: { id: existing.id } });
    await logAudit({
      actorId: ctx.user.id,
      action: "favorite.removed",
      entityType: "GuideProfile",
      entityId: guideProfileId,
      metadata: { agencyId: ctx.agencyId },
    });
  } else {
    await prisma.favorite.create({
      data: { agencyId: ctx.agencyId, guideProfileId },
    });
    await logAudit({
      actorId: ctx.user.id,
      action: "favorite.added",
      entityType: "GuideProfile",
      entityId: guideProfileId,
      metadata: { agencyId: ctx.agencyId },
    });
  }

  revalidatePath(agencyPath(locale, "/discover"));
  revalidatePath(agencyPath(locale, "/favorites"));
  redirect(destination);
}

/* --------------------------------------------------------------------------
 * Messaging (first contact) and invitations
 * ------------------------------------------------------------------------ */

export async function sendFirstMessageAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "STAFF");

  const guideProfileId = formString(formData, "guideProfileId");
  const body = formString(formData, "body").trim();
  if (body.length < 10) {
    return { error: t("error.required"), fieldErrors: { body: t("error.required") } };
  }
  if (body.length > 4000) {
    return { error: t("error.outOfRange"), fieldErrors: { body: t("error.outOfRange") } };
  }

  const limit = rateLimit(`agency-message:${ctx.user.id}`, 20, 5 * 60_000);
  if (!limit.ok) return { error: t("error.rateLimited") };

  const guide = await prisma.guideProfile.findFirst({
    where: { id: guideProfileId, isPublic: true, user: { status: "ACTIVE", deletedAt: null } },
    include: { user: { select: { id: true, locale: true } } },
  });
  if (!guide) return { error: t("error.notFound") };

  const billing = await getAgencyBilling(ctx.agencyId, ctx.user.id);
  const messagingLimit = billing.entitlements?.messagingLimit ?? null;
  if (messagingLimit !== null) {
    const members = await prisma.agencyMember.findMany({
      where: { agencyId: ctx.agencyId },
      select: { userId: true },
    });
    const sentThisMonth = await prisma.message.count({
      where: {
        senderId: { in: members.map((m) => m.userId) },
        conversation: { agencyId: ctx.agencyId },
        createdAt: { gte: startOfBillingMonth() },
      },
    });
    if (sentThisMonth >= messagingLimit) {
      return { error: t("agency.subscription.messagingLimitReached") };
    }
  }

  let conversation = await prisma.conversation.findFirst({
    where: { agencyId: ctx.agencyId, guideProfileId, status: "OPEN" },
    orderBy: { createdAt: "desc" },
  });

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        agencyId: ctx.agencyId,
        guideProfileId,
        participants: {
          create: [{ userId: ctx.user.id }, { userId: guide.userId }],
        },
      },
    });
  } else {
    await prisma.conversationParticipant.upsert({
      where: { conversationId_userId: { conversationId: conversation.id, userId: ctx.user.id } },
      update: {},
      create: { conversationId: conversation.id, userId: ctx.user.id },
    });
  }

  await prisma.$transaction([
    prisma.message.create({
      data: { conversationId: conversation.id, senderId: ctx.user.id, body },
    }),
    prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: new Date() },
    }),
  ]);

  await notify({
    userId: guide.userId,
    type: "NEW_MESSAGE",
    titleKey: "notify.newMessage.title",
    bodyKey: "notify.newMessage.body",
    params: { name: `${ctx.user.firstName} ${ctx.user.lastName}` },
    link: `/${guide.user.locale}/dashboard/guide/messages?conversation=${conversation.id}`,
  });
  await logAudit({
    actorId: ctx.user.id,
    action: "message.sent",
    entityType: "Conversation",
    entityId: conversation.id,
    metadata: { agencyId: ctx.agencyId, guideProfileId },
  });

  revalidatePath(agencyPath(locale, "/messages"));
  revalidatePath(agencyPath(locale, `/messages/${conversation.id}`));
  return { ok: t("agency.discover.messageSent") };
}

export async function inviteGuideAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OPERATIONS");

  const listingId = formString(formData, "listingId");
  const guideProfileId = formString(formData, "guideProfileId");

  const [listing, guide] = await Promise.all([
    prisma.jobListing.findFirst({
      where: { id: listingId, agencyId: ctx.agencyId, status: "PUBLISHED", deletedAt: null },
    }),
    prisma.guideProfile.findFirst({
      where: { id: guideProfileId, isPublic: true, user: { status: "ACTIVE", deletedAt: null } },
      include: { user: { select: { id: true, locale: true } } },
    }),
  ]);
  if (!listing) return { error: t("agency.discover.noListings") };
  if (!guide) return { error: t("error.notFound") };

  if (listing.applicationDeadline < new Date()) {
    return { error: t("agency.applications.deadlinePassed") };
  }

  const alreadyInvited = await prisma.auditLog.findFirst({
    where: {
      action: "invitation.sent",
      entityType: "JobListing",
      entityId: listingId,
      metadata: { path: ["guideProfileId"], equals: guideProfileId },
    },
  });
  if (alreadyInvited) return { ok: t("agency.discover.invited") };

  await notify({
    userId: guide.userId,
    type: "NEW_INVITATION",
    titleKey: "notify.newInvitation.title",
    bodyKey: "notify.newInvitation.body",
    params: { agency: ctx.agencyName, listing: listing.title },
    link: `/${guide.user.locale}/dashboard/guide/opportunities`,
  });
  await logAudit({
    actorId: ctx.user.id,
    action: "invitation.sent",
    entityType: "JobListing",
    entityId: listingId,
    metadata: { agencyId: ctx.agencyId, guideProfileId },
  });

  return { ok: t("agency.discover.invited") };
}

/* --------------------------------------------------------------------------
 * Company profile, logo, destinations, verification
 * ------------------------------------------------------------------------ */

export async function saveCompanyProfileAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "ADMIN");

  const parsed = validate(
    companyProfileSchema,
    {
      name: formString(formData, "name"),
      countryCode: formString(formData, "countryCode").toUpperCase(),
      cityId: formString(formData, "cityId") || undefined,
      registrationNumber: formString(formData, "registrationNumber"),
      website: formString(formData, "website"),
      email: formString(formData, "email"),
      phone: formString(formData, "phone"),
      description: formString(formData, "description"),
      agencyType: formString(formData, "agencyType"),
      customerMarkets: formString(formData, "customerMarkets"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const selectedCity = parsed.data.cityId
    ? await prisma.city.findFirst({ where: { id: parsed.data.cityId, isActive: true } })
    : null;
  if (parsed.data.cityId && !selectedCity) {
    return { fieldErrors: { cityId: t("error.invalidInput") }, error: t("error.invalidInput") };
  }

  const countryCode = selectedCity?.countryCode ?? parsed.data.countryCode;
  const country = await prisma.country.findUnique({ where: { code: countryCode } });
  if (!country) return { fieldErrors: { countryCode: t("error.invalidInput") }, error: t("error.invalidInput") };

  const markets = (parsed.data.customerMarkets ?? "")
    .split(",")
    .map((value) => value.trim().toUpperCase())
    .filter((value) => /^[A-Z]{2}$/.test(value));

  await prisma.agency.update({
    where: { id: ctx.agencyId },
    data: {
      name: parsed.data.name,
      countryCode,
      cityId: selectedCity?.id ?? null,
      registrationNumber: parsed.data.registrationNumber ?? null,
      website: parsed.data.website ?? null,
      email: parsed.data.email,
      phone: parsed.data.phone || null,
      description: parsed.data.description ?? null,
      agencyType: parsed.data.agencyType,
      customerMarkets: markets,
    },
  });

  await logAudit({
    actorId: ctx.user.id,
    action: "agency.profile_updated",
    entityType: "Agency",
    entityId: ctx.agencyId,
  });

  revalidatePath(agencyPath(locale));
  revalidatePath(agencyPath(locale, "/company"));
  return { ok: t("agency.company.saved") };
}

export async function uploadAgencyLogoAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "ADMIN");

  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    return { error: t("error.required"), fieldErrors: { logo: t("error.required") } };
  }

  try {
    const stored = await storeUpload(file, "agency_logo", ctx.user.id);
    await prisma.agency.update({
      where: { id: ctx.agencyId },
      data: { logoFileId: stored.id },
    });
    await logAudit({
      actorId: ctx.user.id,
      action: "agency.logo_uploaded",
      entityType: "Agency",
      entityId: ctx.agencyId,
      metadata: { fileId: stored.id },
    });
    revalidatePath(agencyPath(locale, "/company"));
    return { ok: t("agency.company.logoUpdated") };
  } catch (error) {
    if (error instanceof UploadError) {
      const key =
        error.code === "fileTooLarge"
          ? "error.fileTooLarge"
          : error.code === "fileType"
            ? "error.fileType"
            : "error.uploadFailed";
      return { error: t(key), fieldErrors: { logo: t(key) } };
    }
    return { error: t("error.uploadFailed") };
  }
}

export async function saveAgencyDestinationsAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "ADMIN");

  const cityIds = formStrings(formData, "cityIds");
  if (cityIds.length > 60) return { error: t("error.outOfRange") };

  const valid = await prisma.city.findMany({
    where: { id: { in: cityIds }, isActive: true },
    select: { id: true },
  });
  const validIds = valid.map((city) => city.id);

  await prisma.$transaction([
    prisma.agencyDestination.deleteMany({
      where: { agencyId: ctx.agencyId, cityId: { notIn: validIds } },
    }),
    prisma.agencyDestination.createMany({
      data: validIds.map((cityId) => ({ agencyId: ctx.agencyId, cityId })),
      skipDuplicates: true,
    }),
  ]);

  await logAudit({
    actorId: ctx.user.id,
    action: "agency.destinations_updated",
    entityType: "Agency",
    entityId: ctx.agencyId,
    metadata: { count: validIds.length },
  });

  revalidatePath(agencyPath(locale, "/company"));
  return { ok: t("agency.company.destinationsSaved") };
}

export async function submitAgencyVerificationAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OWNER");

  const agency = await prisma.agency.findUnique({ where: { id: ctx.agencyId } });
  if (!agency) return { error: t("error.notFound") };
  if (agency.verificationStatus === "VERIFIED") return { ok: t("agency.company.alreadyVerified") };
  if (agency.verificationStatus === "PENDING") return { ok: t("agency.company.pendingReview") };

  if (!agency.registrationNumber || !agency.description) {
    return { error: t("agency.overview.completeProfileHint") };
  }

  await prisma.$transaction([
    prisma.agency.update({
      where: { id: ctx.agencyId },
      data: { verificationStatus: "PENDING", verificationSubmittedAt: new Date() },
    }),
    prisma.agencyVerification.create({
      data: { agencyId: ctx.agencyId, status: "PENDING", notes: "Submitted by the agency owner." },
    }),
  ]);

  await notify({
    userId: ctx.user.id,
    type: "AGENCY_VERIFICATION_SUBMITTED",
    titleKey: "notify.agencyVerificationSubmitted.title",
    bodyKey: "notify.agencyVerificationSubmitted.body",
    link: agencyPath(locale, "/company"),
  });
  await logAudit({
    actorId: ctx.user.id,
    action: "agency.verification_submitted",
    entityType: "Agency",
    entityId: ctx.agencyId,
  });

  revalidatePath(agencyPath(locale, "/company"));
  return { ok: t("agency.company.verificationSubmitted") };
}

/* --------------------------------------------------------------------------
 * Team
 * ------------------------------------------------------------------------ */

export async function addTeamMemberAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OWNER");

  const parsed = validate(
    teamMemberSchema,
    { email: formString(formData, "email"), role: formString(formData, "role") },
    t,
  );
  if (!parsed.success) return parsed.state;
  if (!(MEMBER_ROLES as readonly string[]).includes(parsed.data.role)) {
    return { error: t("error.invalidInput") };
  }

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    include: { agencyMemberships: true },
  });
  if (!user || user.deletedAt || user.role !== "AGENCY") {
    return { fieldErrors: { email: t("agency.team.notFound") }, error: t("agency.team.notFound") };
  }
  if (user.agencyMemberships.some((membership) => membership.agencyId === ctx.agencyId)) {
    return { fieldErrors: { email: t("agency.team.alreadyMember") }, error: t("agency.team.alreadyMember") };
  }
  if (user.agencyMemberships.length > 0) {
    return { fieldErrors: { email: t("agency.team.otherAgency") }, error: t("agency.team.otherAgency") };
  }

  await prisma.agencyMember.create({
    data: { agencyId: ctx.agencyId, userId: user.id, role: parsed.data.role },
  });
  await notify({
    userId: user.id,
    type: "SYSTEM",
    titleKey: "notify.system.title",
    bodyKey: "notify.system.body",
    link: agencyPath(user.locale === "tr" ? "tr" : "en"),
  });
  await logAudit({
    actorId: ctx.user.id,
    action: "agency.member_added",
    entityType: "Agency",
    entityId: ctx.agencyId,
    metadata: { memberUserId: user.id, role: parsed.data.role },
  });

  revalidatePath(agencyPath(locale, "/team"));
  return { ok: t("agency.team.added") };
}

export async function updateTeamRoleAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OWNER");

  const memberId = formString(formData, "memberId");
  const role = formString(formData, "role");
  if (!(MEMBER_ROLES as readonly string[]).includes(role)) {
    return { error: t("error.invalidInput") };
  }

  const member = await prisma.agencyMember.findFirst({
    where: { id: memberId, agencyId: ctx.agencyId },
  });
  if (!member) return { error: t("error.notFound") };
  if (member.role === "OWNER") return { error: t("agency.team.ownerProtected") };

  await prisma.agencyMember.update({
    where: { id: member.id },
    data: { role: role as (typeof MEMBER_ROLES)[number] },
  });
  await logAudit({
    actorId: ctx.user.id,
    action: "agency.member_role_updated",
    entityType: "AgencyMember",
    entityId: member.id,
    metadata: { role },
  });

  revalidatePath(agencyPath(locale, "/team"));
  return { ok: t("agency.team.roleUpdated") };
}

export async function removeTeamMemberAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OWNER");

  const memberId = formString(formData, "memberId");
  const member = await prisma.agencyMember.findFirst({
    where: { id: memberId, agencyId: ctx.agencyId },
    include: { agency: { select: { ownerUserId: true } } },
  });
  if (!member) return { error: t("error.notFound") };
  if (member.userId === member.agency.ownerUserId) return { error: t("agency.team.ownerProtected") };

  await prisma.agencyMember.delete({ where: { id: member.id } });
  await logAudit({
    actorId: ctx.user.id,
    action: "agency.member_removed",
    entityType: "Agency",
    entityId: ctx.agencyId,
    metadata: { memberUserId: member.userId },
  });

  revalidatePath(agencyPath(locale, "/team"));
  return { ok: t("agency.team.removed") };
}

/* --------------------------------------------------------------------------
 * Notification preferences, closure, billing
 * ------------------------------------------------------------------------ */

export async function updateNotificationPreferencesAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale);

  const emailEnabled = formBool(formData, "emailEnabled");
  const marketingOptIn = formBool(formData, "marketingOptIn");

  await prisma.notificationPreference.upsert({
    where: { userId: ctx.user.id },
    update: { emailEnabled, marketingOptIn },
    create: { userId: ctx.user.id, emailEnabled, marketingOptIn },
  });
  await logAudit({
    actorId: ctx.user.id,
    action: "account.notification_preferences_updated",
    entityType: "User",
    entityId: ctx.user.id,
    metadata: { emailEnabled, marketingOptIn },
  });

  return { ok: t("agency.settings.saved") };
}

export async function requestAgencyClosureAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OWNER");

  const reason = formString(formData, "reason").trim();
  if (reason.length < 20) {
    return { error: t("error.required"), fieldErrors: { reason: t("error.required") } };
  }

  const pendingAssignments = await prisma.assignment.count({
    where: {
      agencyId: ctx.agencyId,
      status: { in: ["OFFERED", "ACCEPTED", "CONFIRMED", "IN_PROGRESS"] },
    },
  });

  await prisma.supportTicket.create({
    data: {
      userId: ctx.user.id,
      name: `${ctx.user.firstName} ${ctx.user.lastName}`,
      email: ctx.user.email,
      subject: `Agency closure request — ${ctx.agencyName}`,
      message: `${reason}\n\nAgency: ${ctx.agencyId}\nOpen assignments: ${pendingAssignments}`,
      priority: pendingAssignments > 0 ? "high" : "normal",
    },
  });
  await logAudit({
    actorId: ctx.user.id,
    action: "agency.closure_requested",
    entityType: "Agency",
    entityId: ctx.agencyId,
    metadata: { pendingAssignments },
  });

  return { ok: t("agency.settings.closureRequested") };
}

export async function startPlanChangeAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OWNER");

  const planId = formString(formData, "planId");
  const plan = await prisma.subscriptionPlan.findFirst({
    where: { id: planId, audience: "AGENCY", isActive: true },
  });
  if (!plan) return { error: t("error.notFound") };

  await logAudit({
    actorId: ctx.user.id,
    action: "billing.plan_change_requested",
    entityType: "SubscriptionPlan",
    entityId: plan.id,
    metadata: { agencyId: ctx.agencyId, billingEnabled: env.billingEnabled },
  });

  // No payment provider is configured in this environment. Never simulate a
  // successful checkout or activate a paid plan without a verified payment.
  return {
    error: env.billingEnabled ? t("agency.subscription.checkoutUnavailable") : t("agency.subscription.billingNotConfigured"),
  };
}

export async function cancelSubscriptionAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const ctx = await requireAgency(locale, "OWNER");

  const subscription = await prisma.subscription.findFirst({
    where: { agencyId: ctx.agencyId, status: { in: ["ACTIVE", "TRIALING", "PAST_DUE"] } },
    orderBy: { createdAt: "desc" },
  });
  if (!subscription) return { error: t("error.notFound") };
  if (subscription.provider !== "manual" && !env.billingEnabled) {
    return { error: t("agency.subscription.billingNotConfigured") };
  }

  await prisma.subscription.update({
    where: { id: subscription.id },
    data: { cancelAtPeriodEnd: true, canceledAt: new Date() },
  });
  await notify({
    userId: subscription.userId,
    type: "SUBSCRIPTION_CANCELED",
    titleKey: "notify.subscriptionCanceled.title",
    bodyKey: "notify.subscriptionCanceled.body",
    params: { date: formatDate(subscription.currentPeriodEnd, locale) },
    link: agencyPath(locale, "/subscription"),
  });
  await logAudit({
    actorId: ctx.user.id,
    action: "billing.subscription_cancel_requested",
    entityType: "Subscription",
    entityId: subscription.id,
    metadata: { agencyId: ctx.agencyId } as Prisma.InputJsonValue,
  });

  revalidatePath(agencyPath(locale, "/subscription"));
  return { ok: t("agency.subscription.cancelled") };
}
