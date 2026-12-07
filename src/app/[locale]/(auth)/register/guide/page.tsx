import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { registerGuideAction } from "@/lib/actions/auth";
import { ActionForm, Field } from "@/components/ui/form";
import { Card, Checkbox, Input } from "@/components/ui/primitives";

export const metadata = { title: "Guide registration" };

export default async function RegisterGuidePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  return (
    <Card className="p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-petrol-500">
        {t("auth.register.step", { step: 1, total: 2 })}
      </p>
      <h1 className="mt-1 text-2xl font-semibold text-petrol-900">{t("auth.register.guideTitle")}</h1>
      <p className="mt-1.5 text-sm text-muted">{t("auth.register.asGuideHelp")}</p>

      <div className="mt-6">
        <ActionForm action={registerGuideAction} locale={locale} submitLabel={t("auth.register.submitGuide")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("label.firstName")} name="firstName" required>
              <Input id="firstName" name="firstName" autoComplete="given-name" required />
            </Field>
            <Field label={t("label.lastName")} name="lastName" required>
              <Input id="lastName" name="lastName" autoComplete="family-name" required />
            </Field>
          </div>
          <Field label={t("label.email")} name="email" required>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>
          <Field label={t("label.phone")} name="phone" hint={t("guide.profile.personalHelp")}>
            <Input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="+358 40 123 4567" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("label.password")} name="password" required hint={t("auth.password.help")}>
              <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
            </Field>
            <Field label={t("label.confirmPassword")} name="confirmPassword" required>
              <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={10} required />
            </Field>
          </div>

          <div className="space-y-2.5 rounded-lg border border-line bg-sand/60 p-4">
            <label htmlFor="terms" className="flex items-start gap-2.5 text-sm text-slate-700">
              <Checkbox id="terms" name="terms" required className="mt-0.5" />
              <span>
                {t("auth.register.terms")}{" "}
                <Link href={`/${locale}/legal/terms`} className="font-medium text-petrol-700 underline">
                  {t("footer.terms")}
                </Link>
                {" · "}
                <Link href={`/${locale}/legal/privacy`} className="font-medium text-petrol-700 underline">
                  {t("footer.privacy")}
                </Link>
              </span>
            </label>
            <label htmlFor="marketing" className="flex items-start gap-2.5 text-sm text-slate-700">
              <Checkbox id="marketing" name="marketing" className="mt-0.5" />
              <span>{t("auth.register.marketing")}</span>
            </label>
          </div>
        </ActionForm>
      </div>

      <p className="mt-5 border-t border-line pt-4 text-sm text-muted">
        {t("auth.register.haveAccount")}{" "}
        <Link href={`/${locale}/login`} className="font-semibold text-petrol-800 hover:underline">
          {t("nav.login")}
        </Link>
      </p>
    </Card>
  );
}
