import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { resetPasswordAction } from "@/lib/actions/auth";
import { ActionForm, Field } from "@/components/ui/form";
import { Alert, Card, Input } from "@/components/ui/primitives";

export const metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({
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
  const token = typeof query.token === "string" ? query.token : "";

  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-2xl font-semibold text-petrol-900">{t("auth.reset.title")}</h1>
      <p className="mt-1.5 text-sm text-muted">{t("auth.reset.subtitle")}</p>

      {token ? (
        <div className="mt-6">
          <ActionForm
            action={resetPasswordAction}
            locale={locale}
            submitLabel={t("auth.reset.submit")}
            hidden={{ token }}
          >
            <Field label={t("label.newPassword")} name="password" required hint={t("auth.password.help")}>
              <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
            </Field>
            <Field label={t("label.confirmPassword")} name="confirmPassword" required>
              <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={10} required />
            </Field>
          </ActionForm>
        </div>
      ) : (
        <div className="mt-6">
          <Alert tone="danger">{t("auth.reset.invalid")}</Alert>
          <p className="mt-4 text-sm">
            <Link href={`/${locale}/forgot-password`} className="font-medium text-petrol-800 hover:underline">
              {t("auth.login.forgot")}
            </Link>
          </p>
        </div>
      )}
    </Card>
  );
}
