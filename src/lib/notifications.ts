import "server-only";
import type { NotificationType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getTranslator } from "@/lib/i18n";
import { env } from "@/lib/env";
import { emailLayout, sendEmail } from "@/lib/email";

export type NotificationInput = {
  userId: string;
  type: NotificationType;
  titleKey: string;
  bodyKey?: string;
  params?: Record<string, string | number>;
  link?: string;
  email?: boolean;
};

export const NOTIFICATION_TITLE_KEYS: Record<NotificationType, string> = {
  WELCOME: "notify.welcome.title",
  EMAIL_VERIFICATION: "notify.verify.title",
  PASSWORD_RESET: "notify.reset.title",
  GUIDE_VERIFICATION_SUBMITTED: "notify.guideVerificationSubmitted.title",
  GUIDE_VERIFICATION_APPROVED: "notify.guideVerificationApproved.title",
  GUIDE_VERIFICATION_REJECTED: "notify.guideVerificationRejected.title",
  AGENCY_VERIFICATION_SUBMITTED: "notify.agencyVerificationSubmitted.title",
  AGENCY_VERIFICATION_APPROVED: "notify.agencyVerificationApproved.title",
  AGENCY_VERIFICATION_REJECTED: "notify.agencyVerificationRejected.title",
  NEW_APPLICATION: "notify.newApplication.title",
  APPLICATION_ACCEPTED: "notify.applicationAccepted.title",
  APPLICATION_REJECTED: "notify.applicationRejected.title",
  NEW_INVITATION: "notify.newInvitation.title",
  NEW_OFFER: "notify.newOffer.title",
  OFFER_ACCEPTED: "notify.offerAccepted.title",
  OFFER_REJECTED: "notify.offerRejected.title",
  NEW_MESSAGE: "notify.newMessage.title",
  ASSIGNMENT_CONFIRMED: "notify.assignmentConfirmed.title",
  ASSIGNMENT_CANCELLED: "notify.assignmentCancelled.title",
  ASSIGNMENT_UPCOMING: "notify.assignmentUpcoming.title",
  REVIEW_REQUEST: "notify.reviewRequest.title",
  REVIEW_RECEIVED: "notify.reviewReceived.title",
  SUBSCRIPTION_RENEWED: "notify.subscriptionRenewed.title",
  PAYMENT_FAILED: "notify.paymentFailed.title",
  SUBSCRIPTION_CANCELED: "notify.subscriptionCanceled.title",
  LISTING_PUBLISHED: "notify.listingPublished.title",
  SYSTEM: "notify.system.title",
};

/**
 * Persist an in-app notification and, when the user allows it, send an email.
 * Failures never block the business action that triggered them.
 */
export async function notify(input: NotificationInput): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: input.userId },
      include: { notificationPreference: true },
    });
    if (!user || user.deletedAt) return;

    await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        titleKey: input.titleKey,
        bodyKey: input.bodyKey ?? null,
        params: (input.params ?? {}) as Prisma.InputJsonValue,
        link: input.link ?? null,
      },
    });

    const emailAllowed = input.email !== false && (user.notificationPreference?.emailEnabled ?? true);
    if (!emailAllowed || !env.emailConfigured) return;

    const t = getTranslator(user.locale);
    const title = t(input.titleKey as Parameters<typeof t>[0], input.params);
    const body = input.bodyKey ? t(input.bodyKey as Parameters<typeof t>[0], input.params) : "";
    const url = input.link ? `${env.appUrl}${input.link}` : env.appUrl;

    await sendEmail({
      to: user.email,
      userId: user.id,
      subject: `${title} · GuideHub`,
      html: emailLayout({
        locale: user.locale,
        heading: title,
        body: `<p>${escape(body)}</p>`,
        ctaLabel: t("action.open"),
        ctaUrl: url,
      }),
      text: `${title}\n\n${body}\n\n${url}`,
    });
    await prisma.notification.updateMany({
      where: { userId: user.id, readAt: null, titleKey: input.titleKey },
      data: { emailedAt: new Date() },
    });
  } catch (error) {
    console.error("notification_failed", error);
  }
}

function escape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
