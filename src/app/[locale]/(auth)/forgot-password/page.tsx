import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { forgotPasswordAction } from "@/lib/actions/auth";
import { ActionForm, Field } from "@/components/ui/form";
import { Card, Input } from "@/components/ui/primitives";

export const metadata = { title: "Reset password" };

export default async function ForgotPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  return (
    <Card className="p-6 sm:p-8">
      <h1 className="text-2xl font-semibold text-petrol-900">{t("auth.forgot.title")}</h1>
      <p className="mt-1.5 text-sm text-muted">{t("auth.forgot.subtitle")}</p>

      <div className="mt-6">
        <ActionForm action={forgotPasswordAction} locale={locale} submitLabel={t("auth.forgot.submit")}>
          <Field label={t("label.email")} name="email" required>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>
        </ActionForm>
      </div>

      <p className="mt-6 border-t border-line pt-4 text-sm">
        <Link href={`/${locale}/login`} className="font-medium text-petrol-800 hover:underline">
          {t("auth.forgot.backToLogin")}
        </Link>
      </p>
    </Card>
  );
}
