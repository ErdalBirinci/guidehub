import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { loginAction } from "@/lib/actions/auth";
import { ActionForm, Field } from "@/components/ui/form";
import { Alert, Card, Input, buttonClasses } from "@/components/ui/primitives";
import { safeNextPath } from "@/lib/actions/helpers";

export const metadata = { title: "Log in" };

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const query = await searchParams;
  const t = getTranslator(locale);
  const next = typeof query.next === "string" ? safeNextPath(query.next, "") : "";
  const isDev = process.env.NODE_ENV !== "production";

  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-2xl font-semibold text-petrol-900">{t("auth.login.title")}</h1>
      <p className="mt-1.5 text-sm text-muted">{t("auth.login.subtitle")}</p>

      {query.reset ? (
        <div className="mt-5">
          <Alert tone="success">{t("auth.reset.success")}</Alert>
        </div>
      ) : null}
      {query.verified ? (
        <div className="mt-5">
          <Alert tone="success">{t("auth.verify.success")}</Alert>
        </div>
      ) : null}

      <div className="mt-6">
        <ActionForm action={loginAction} locale={locale} submitLabel={t("auth.login.submit")} hidden={next ? { next } : undefined}>
          <Field label={t("label.email")} name="email" required>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>
          <Field label={t("label.password")} name="password" required>
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </Field>
          <div className="flex justify-end">
            <Link href={`/${locale}/forgot-password`} className="text-sm font-medium text-petrol-700 hover:underline">
              {t("auth.login.forgot")}
            </Link>
          </div>
        </ActionForm>
      </div>

      <p className="mt-6 border-t border-line pt-5 text-sm text-muted">
        {t("auth.login.noAccount")}{" "}
        <Link href={`/${locale}/register`} className="font-semibold text-petrol-800 hover:underline">
          {t("auth.login.createAccount")}
        </Link>
      </p>

      {isDev ? (
        <div className="mt-6 rounded-lg border border-dashed border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
          <p className="font-semibold">{t("auth.login.demoTitle")}</p>
          <p className="mt-1">{t("auth.login.demoHelp")}</p>
          <ul className="mt-2 space-y-1 font-mono text-[0.6875rem]">
            <li>aino@demo.guidehub.fi · GuideHubDemo1!</li>
            <li>agency@demo.guidehub.fi · GuideHubDemo1!</li>
            <li>admin@demo.guidehub.fi · GuideHubDemo1!</li>
          </ul>
        </div>
      ) : null}

      <p className="mt-6 text-center text-xs text-muted">
        <Link href={`/${locale}`} className={buttonClasses("ghost", "sm")}>
          {t("action.backHome")}
        </Link>
      </p>
    </Card>
  );
}
