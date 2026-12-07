import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { ButtonLink, SectionHeading } from "@/components/ui/primitives";

export const metadata = { title: "For travel agencies" };

export default async function ForAgenciesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const bullets = [1, 2, 3, 4].map((index) => t(`home.agencies.bullet${index}` as never));
  const steps = [1, 2, 3].map((index) => ({
    title: t(`home.how.step${index}.title` as never),
    body: t(`home.how.step${index}.body` as never),
  }));

  return (
    <div>
      <section className="border-b border-line bg-petrol-950 py-14 text-white">
        <div className="container-page grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-turquoise-300">{t("home.agencies.eyebrow")}</p>
            <h1 className="mt-3 text-3xl font-semibold leading-tight text-white sm:text-4xl">{t("home.agencies.title")}</h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-petrol-100">{t("home.agencies.body")}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href={`/${locale}/register/agency`} size="lg">
                {t("nav.joinAsAgency")}
              </ButtonLink>
              <ButtonLink href={`/${locale}/guides`} variant="onDark" size="lg">
                {t("home.hero.primaryCta")}
              </ButtonLink>
            </div>
          </div>
          <ul className="space-y-3 rounded-2xl border border-white/15 bg-petrol-900 p-6">
            {bullets.map((bullet) => (
              <li key={bullet} className="flex gap-3 text-sm text-petrol-100">
                <span className="mt-0.5 text-turquoise-300" aria-hidden="true">
                  ✓
                </span>
                {bullet}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="py-12">
        <div className="container-page">
          <SectionHeading title={t("home.how.title")} description={t("home.how.eyebrow")} />
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title} className="rounded-xl border border-line bg-white p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-petrol-800 text-sm font-semibold text-white">
                  {index + 1}
                </span>
                <h2 className="mt-3 text-base font-semibold text-petrol-900">{step.title}</h2>
                <p className="mt-1 text-sm text-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-y border-line bg-sand py-12">
        <div className="container-page grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-line bg-white p-6">
            <h2 className="text-lg font-semibold text-petrol-900">{t("home.compare.title")}</h2>
            <ul className="mt-4 space-y-2 text-sm text-slate-700">
              {[1, 2, 3, 4, 5].map((index) => (
                <li key={index} className="flex gap-2">
                  <span className="text-petrol-500" aria-hidden="true">
                    →
                  </span>
                  {t(`home.compare.guidehub${index}` as never)}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-line bg-white p-6">
            <h2 className="text-lg font-semibold text-petrol-900">{t("home.trust.title")}</h2>
            <p className="mt-2 text-sm text-muted">{t("home.trust.body")}</p>
            <ul className="mt-4 space-y-3 text-sm">
              {[1, 2, 3].map((index) => (
                <li key={index}>
                  <p className="font-semibold text-petrol-900">{t(`home.trust.item${index}.title` as never)}</p>
                  <p className="text-muted">{t(`home.trust.item${index}.body` as never)}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="py-12">
        <div className="container-page text-center">
          <h2 className="text-2xl font-semibold text-petrol-900">{t("home.cta.title")}</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted">{t("home.cta.body")}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <ButtonLink href={`/${locale}/register/agency`}>{t("home.cta.agency")}</ButtonLink>
            <ButtonLink href={`/${locale}/pricing`} variant="outline">
              {t("home.pricing.cta")}
            </ButtonLink>
          </div>
        </div>
      </section>
    </div>
  );
}
