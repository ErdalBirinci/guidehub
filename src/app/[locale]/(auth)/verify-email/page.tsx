import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { resendVerificationAction } from "@/lib/actions/auth";
import { ActionForm } from "@/components/ui/form";
import { Alert, ButtonLink, Card } from "@/components/ui/primitives";

export const metadata = { title: "Verify email" };

export default async function VerifyEmailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const query = await searchParams;
  const user = await getCurrentUser();

  const verified = query.verified === "1" || Boolean(user?.emailVerifiedAt);
  const invalid = query.error === "invalid";

  let devLink: string | null = null;
  if (user && !process.env.RESEND_API_KEY && process.env.NODE_ENV !== "production" && !verified) {
    const latest = await prisma.emailOutbox.findFirst({
      where: { to: user.email, subject: { contains: "GuideHub" } },
      orderBy: { createdAt: "desc" },
    });
    const match = latest?.text?.match(/https?:\/\/\S+/);
    devLink = match ? match[0] : null;
  }

  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-2xl font-semibold text-petrol-900">{t("auth.verify.title")}</h1>
      {user ? (
        <p className="mt-1.5 text-sm text-muted">{t("auth.verify.subtitle", { email: user.email })}</p>
      ) : null}

      <div className="mt-5 space-y-4">
        {verified ? (
          <Alert tone="success">{t("auth.verify.success")}</Alert>
        ) : invalid ? (
          <Alert tone="danger">{t("auth.verify.invalid")}</Alert>
        ) : (
          <Alert tone="info">{t("auth.verify.requiredBody")}</Alert>
        )}

        {devLink ? (
          <Alert tone="warning" title={t("auth.verify.devNotice")}>
            <a href={devLink} className="break-all font-mono text-xs underline">
              {devLink}
            </a>
          </Alert>
        ) : null}
      </div>

      {!verified && user ? (
        <div className="mt-6">
          <ActionForm action={resendVerificationAction} locale={locale} submitLabel={t("auth.verify.resend")} submitVariant="secondary" />
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-5">
        <ButtonLink href={`/${locale}/dashboard`} variant="primary" size="sm">
          {t("nav.dashboard")}
        </ButtonLink>
        <Link href={`/${locale}`} className="self-center text-sm text-muted hover:underline">
          {t("action.backHome")}
        </Link>
      </div>
    </Card>
  );
}
