import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { submitContactAction } from "@/lib/actions/support";
import { SectionHeading, Checkbox, Input, Textarea } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";

export const metadata = { title: "Contact GuideHub" };

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const settings = await getSettings();

  return (
    <div className="container-page py-12">
      <SectionHeading eyebrow={t("nav.contact")} title={t("contact.title")} description={t("contact.subtitle")} />

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-xl border border-line bg-white p-6">
          <ActionForm action={submitContactAction} locale={locale} submitLabel={t("contact.form.submit")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("contact.form.name")} name="name" required>
                <Input id="name" name="name" autoComplete="name" required minLength={2} maxLength={120} />
              </Field>
              <Field label={t("contact.form.email")} name="email" required>
                <Input id="email" name="email" type="email" autoComplete="email" required />
              </Field>
            </div>
            <Field label={t("contact.form.subject")} name="subject" required>
              <Input id="subject" name="subject" required minLength={3} maxLength={160} />
            </Field>
            <Field label={t("contact.form.message")} name="message" required>
              <Textarea id="message" name="message" rows={6} required minLength={20} maxLength={4000} />
            </Field>
            <label className="flex items-start gap-3 text-sm text-slate-700">
              <Checkbox name="consent" value="on" required className="mt-0.5" />
              <span>{t("contact.form.consent")}</span>
            </label>
          </ActionForm>
        </div>

        <aside className="space-y-4">
          <div className="rounded-xl border border-line bg-sand p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{t("contact.details")}</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted">{t("contact.supportEmail")}</dt>
                <dd className="font-medium text-petrol-900">{String(settings["platform.supportEmail"])}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("contact.supportPhone")}</dt>
                <dd className="font-medium text-petrol-900">{String(settings["platform.supportPhone"])}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("contact.company")}</dt>
                <dd className="font-medium text-petrol-900">{String(settings["platform.companyName"])}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">{t("contact.businessHours")}</dt>
              </div>
            </dl>
            <p className="mt-4 border-t border-line pt-4 text-xs text-muted">{t("contact.responseTime")}</p>
          </div>
          <div className="rounded-xl border border-line bg-white p-6 text-sm">
            <h2 className="font-semibold text-petrol-900">{t("contact.forAgencies")}</h2>
            <p className="mt-1 text-muted">{t("home.agencies.body")}</p>
            <h2 className="mt-4 font-semibold text-petrol-900">{t("contact.forGuides")}</h2>
            <p className="mt-1 text-muted">{t("home.guides.bullet3")}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
