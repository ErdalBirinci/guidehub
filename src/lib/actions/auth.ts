"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { getTranslator, resolveLocale } from "@/lib/i18n";
import { hashPassword, verifyPassword, passwordProblems } from "@/lib/auth/password";
import { createSession, destroySession, getCurrentUser } from "@/lib/auth/session";
import { consumeToken, issueToken } from "@/lib/auth/tokens";
import { rateLimit, resetRateLimit } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";
import { notify } from "@/lib/notifications";
import { emailLayout, sendEmail } from "@/lib/email";
import { getSettings } from "@/lib/settings";
import { slugify, uniqueSuffix } from "@/lib/slug";
import {
  forgotPasswordSchema,
  loginSchema,
  registerAgencySchema,
  registerGuideSchema,
  resetPasswordSchema,
  changePasswordSchema,
} from "@/lib/validation";
import {
  formString,
  safeNextPath,
  translatorFrom,
  validate,
  type FormState,
} from "./helpers";

async function clientMeta() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  return {
    ip: forwarded ? forwarded.split(",")[0]?.trim() : h.get("x-real-ip") ?? undefined,
    userAgent: h.get("user-agent") ?? undefined,
  };
}

function dashboardPath(locale: string, role: string): string {
  if (role === "ADMIN") return `/${locale}/dashboard/admin`;
  if (role === "AGENCY") return `/${locale}/dashboard/agency`;
  return `/${locale}/dashboard/guide`;
}

async function sendVerification(userId: string, email: string, locale: string, firstName: string) {
  const t = getTranslator(locale);
  const token = await issueToken(userId, "EMAIL_VERIFICATION", 60 * 24);
  const url = `${env.appUrl}/${locale}/verify-email?token=${token}`;
  const heading = t("notify.verify.title");
  const body = t("notify.verify.body");
  await sendEmail({
    to: email,
    userId,
    subject: `${heading} · GuideHub`,
    html: emailLayout({
      locale,
      heading,
      body: `<p>${body}</p><p>${firstName}</p>`,
      ctaLabel: t("auth.verify.openLink"),
      ctaUrl: url,
    }),
    text: `${heading}\n\n${body}\n\n${url}`,
  });
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const parsed = validate(
    loginSchema,
    { email: formString(formData, "email"), password: formString(formData, "password") },
    t,
  );
  if (!parsed.success) return parsed.state;

  const meta = await clientMeta();
  const emailLimit = rateLimit(`login:${parsed.data.email}`, 8, 15 * 60_000);
  const ipLimit = rateLimit(`login-ip:${meta.ip ?? "unknown"}`, 30, 15 * 60_000);
  if (!emailLimit.ok || !ipLimit.ok) {
    return { error: t("error.rateLimited") };
  }

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || user.deletedAt) {
    return { error: t("error.invalidCredentials") };
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return { error: t("error.locked") };
  }

  const valid = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!valid) {
    const settings = await getSettings();
    const failed = user.failedLoginCount + 1;
    const lock = failed >= Number(settings["auth.maxFailedLogins"]);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: failed,
        lockedUntil: lock ? new Date(Date.now() + Number(settings["auth.lockoutMinutes"]) * 60_000) : null,
      },
    });
    await logAudit({
      actorId: user.id,
      action: "auth.login_failed",
      entityType: "User",
      entityId: user.id,
      ipAddress: meta.ip,
    });
    return { error: t("error.invalidCredentials") };
  }

  if (user.status !== "ACTIVE") {
    return { error: t("error.forbidden") };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  resetRateLimit(`login:${parsed.data.email}`);
  await createSession(user.id, meta);
  await logAudit({
    actorId: user.id,
    action: "auth.login",
    entityType: "User",
    entityId: user.id,
    ipAddress: meta.ip,
  });

  const next = safeNextPath(formString(formData, "next"), dashboardPath(locale, user.role));
  redirect(next);
}

export async function logoutAction(formData: FormData): Promise<void> {
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await getCurrentUser();
  if (user) {
    await logAudit({ actorId: user.id, action: "auth.logout", entityType: "User", entityId: user.id });
  }
  await destroySession();
  redirect(`/${locale}`);
}

async function grantEarlyAdopterPromotion(userId: string) {
  const settings = await getSettings();
  if (!settings["promotion.first200.enabled"]) return;

  const promotion = await prisma.promotion.findUnique({ where: { code: "first200" } });
  if (!promotion || !promotion.isActive) return;
  if (promotion.startsAt > new Date() || promotion.endsAt < new Date()) return;

  const plan = await prisma.subscriptionPlan.findUnique({ where: { code: promotion.planCode } });
  if (!plan) return;

  try {
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.promotion.updateMany({
        where: { id: promotion.id, claimedCount: { lt: promotion.capacity } },
        data: { claimedCount: { increment: 1 } },
      });
      if (claimed.count !== 1) return;
      await tx.promotionClaim.create({ data: { promotionId: promotion.id, userId } });
      await tx.subscription.create({
        data: {
          planId: plan.id,
          userId,
          status: "ACTIVE",
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date(Date.now() + promotion.durationDays * 86_400_000),
          promoGrant: true,
          provider: "promotion",
        },
      });
    });
  } catch (error) {
    // A duplicate claim is harmless; registration must not fail because of it.
    console.error("promo_claim_failed", error);
  }
}

export async function registerGuideAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const parsed = validate(
    registerGuideSchema,
    {
      firstName: formString(formData, "firstName"),
      lastName: formString(formData, "lastName"),
      email: formString(formData, "email"),
      password: formString(formData, "password"),
      confirmPassword: formString(formData, "confirmPassword"),
      phone: formString(formData, "phone"),
      terms: formString(formData, "terms"),
      marketing: formString(formData, "marketing"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const meta = await clientMeta();
  if (!rateLimit(`register-ip:${meta.ip ?? "unknown"}`, 12, 60 * 60_000).ok) {
    return { error: t("error.rateLimited") };
  }

  const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) return { fieldErrors: { email: t("auth.register.emailExists") }, error: t("auth.register.emailExists") };

  const passwordHash = await hashPassword(parsed.data.password);
  const user = await prisma.user.create({
    data: {
      email: parsed.data.email,
      passwordHash,
      role: "GUIDE",
      firstName: parsed.data.firstName,
      lastName: parsed.data.lastName,
      phone: parsed.data.phone || null,
      locale,
      notificationPreference: { create: { marketingOptIn: Boolean(parsed.data.marketing) } },
      guideProfile: {
        create: {
          displayName: `${parsed.data.firstName} ${parsed.data.lastName}`.trim(),
          isPublic: true,
          visibleInSearch: true,
        },
      },
    },
  });

  await logAudit({
    actorId: user.id,
    action: "auth.register_guide",
    entityType: "User",
    entityId: user.id,
    metadata: { termsAcceptedAt: new Date().toISOString(), marketingOptIn: Boolean(parsed.data.marketing) },
    ipAddress: meta.ip,
  });

  await grantEarlyAdopterPromotion(user.id);
  await sendVerification(user.id, user.email, locale, user.firstName);
  await notify({
    userId: user.id,
    type: "WELCOME",
    titleKey: "notify.welcome.title",
    bodyKey: "notify.welcome.body",
    link: `/${locale}/dashboard/guide`,
  });

  await createSession(user.id, meta);
  redirect(`/${locale}/verify-email?sent=1`);
}

export async function registerAgencyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const parsed = validate(
    registerAgencySchema,
    {
      firstName: formString(formData, "firstName"),
      lastName: formString(formData, "lastName"),
      email: formString(formData, "email"),
      password: formString(formData, "password"),
      confirmPassword: formString(formData, "confirmPassword"),
      companyName: formString(formData, "companyName"),
      companyCountry: formString(formData, "companyCountry").toUpperCase(),
      phone: formString(formData, "phone"),
      terms: formString(formData, "terms"),
      marketing: formString(formData, "marketing"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const meta = await clientMeta();
  if (!rateLimit(`register-ip:${meta.ip ?? "unknown"}`, 12, 60 * 60_000).ok) {
    return { error: t("error.rateLimited") };
  }

  const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) return { fieldErrors: { email: t("auth.register.emailExists") }, error: t("auth.register.emailExists") };

  const country = await prisma.country.findUnique({ where: { code: parsed.data.companyCountry } });
  if (!country) return { fieldErrors: { companyCountry: t("error.invalidInput") }, error: t("error.invalidInput") };

  const baseSlug = slugify(parsed.data.companyName);
  let slug = `${baseSlug}-${uniqueSuffix()}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    const clash = await prisma.agency.findUnique({ where: { slug } });
    if (!clash) break;
    slug = `${baseSlug}-${uniqueSuffix()}`;
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const user = await prisma.user.create({
    data: {
      email: parsed.data.email,
      passwordHash,
      role: "AGENCY",
      firstName: parsed.data.firstName,
      lastName: parsed.data.lastName,
      phone: parsed.data.phone || null,
      locale,
      notificationPreference: { create: { marketingOptIn: Boolean(parsed.data.marketing) } },
    },
  });

  await prisma.agency.create({
    data: {
      name: parsed.data.companyName,
      slug,
      ownerUserId: user.id,
      countryCode: parsed.data.companyCountry,
      email: parsed.data.email,
      phone: parsed.data.phone || null,
      members: { create: { userId: user.id, role: "OWNER" } },
    },
  });

  await logAudit({
    actorId: user.id,
    action: "auth.register_agency",
    entityType: "User",
    entityId: user.id,
    metadata: { agencyName: parsed.data.companyName, termsAcceptedAt: new Date().toISOString() },
    ipAddress: meta.ip,
  });

  await sendVerification(user.id, user.email, locale, user.firstName);
  await notify({
    userId: user.id,
    type: "WELCOME",
    titleKey: "notify.welcome.title",
    bodyKey: "notify.welcome.body",
    link: `/${locale}/dashboard/agency`,
  });

  await createSession(user.id, meta);
  redirect(`/${locale}/verify-email?sent=1`);
}

export async function resendVerificationAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const user = await getCurrentUser();
  if (!user) return { error: t("error.unauthorized") };
  if (user.emailVerifiedAt) return { ok: t("auth.verify.alreadyVerified") };

  const limit = rateLimit(`verify-resend:${user.id}`, 3, 15 * 60_000);
  if (!limit.ok) return { error: t("error.rateLimited") };

  await sendVerification(user.id, user.email, user.locale, user.firstName);
  return { ok: t("auth.verify.resent") };
}

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const parsed = validate(forgotPasswordSchema, { email: formString(formData, "email") }, t);
  if (!parsed.success) return parsed.state;

  const meta = await clientMeta();
  if (!rateLimit(`forgot:${parsed.data.email}`, 3, 60 * 60_000).ok) {
    return { ok: t("auth.forgot.sent") };
  }

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (user && !user.deletedAt) {
    const token = await issueToken(user.id, "PASSWORD_RESET", 60);
    const url = `${env.appUrl}/${locale}/reset-password?token=${token}`;
    const heading = t("notify.reset.title");
    await sendEmail({
      to: user.email,
      userId: user.id,
      subject: `${heading} · GuideHub`,
      html: emailLayout({
        locale,
        heading,
        body: `<p>${t("notify.reset.body")}</p>`,
        ctaLabel: t("auth.reset.submit"),
        ctaUrl: url,
      }),
      text: `${heading}\n\n${url}`,
    });
    await logAudit({
      actorId: user.id,
      action: "auth.password_reset_requested",
      entityType: "User",
      entityId: user.id,
      ipAddress: meta.ip,
    });
    if (!env.emailConfigured && !env.isProduction) {
      return { ok: `${t("auth.forgot.sent")} ${url}` };
    }
  }
  return { ok: t("auth.forgot.sent") };
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const locale = resolveLocale(formString(formData, "locale"));
  const parsed = validate(
    resetPasswordSchema,
    {
      token: formString(formData, "token"),
      password: formString(formData, "password"),
      confirmPassword: formString(formData, "confirmPassword"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const consumed = await consumeToken(parsed.data.token, "PASSWORD_RESET");
  if (!consumed) return { error: t("auth.reset.invalid") };

  const problems = passwordProblems(parsed.data.password);
  if (problems.length > 0) return { fieldErrors: { password: t(problems[0] as never) } };

  const passwordHash = await hashPassword(parsed.data.password);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: consumed.userId },
      data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
    }),
    prisma.session.deleteMany({ where: { userId: consumed.userId } }),
  ]);
  await logAudit({
    actorId: consumed.userId,
    action: "auth.password_reset",
    entityType: "User",
    entityId: consumed.userId,
  });
  redirect(`/${locale}/login?reset=1`);
}

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);
  const user = await getCurrentUser();
  if (!user) return { error: t("error.unauthorized") };

  const parsed = validate(
    changePasswordSchema,
    {
      currentPassword: formString(formData, "currentPassword"),
      newPassword: formString(formData, "newPassword"),
      confirmPassword: formString(formData, "confirmPassword"),
    },
    t,
  );
  if (!parsed.success) return parsed.state;

  const record = await prisma.user.findUnique({ where: { id: user.id } });
  if (!record) return { error: t("error.unauthorized") };
  const valid = await verifyPassword(parsed.data.currentPassword, record.passwordHash);
  if (!valid) return { fieldErrors: { currentPassword: t("account.wrongPassword") }, error: t("account.wrongPassword") };

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(parsed.data.newPassword) },
  });
  await logAudit({ actorId: user.id, action: "account.password_changed", entityType: "User", entityId: user.id });
  return { ok: t("account.passwordChanged") };
}
