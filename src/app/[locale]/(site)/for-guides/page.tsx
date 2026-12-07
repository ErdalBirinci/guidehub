import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { ButtonLink, SectionHeading } from "@/components/ui/primitives";

export const metadata = { title: "For guides" };

export default async function ForGuidesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const bullets = [1, 2, 3, 4].map((index) => t(`home.guides.bullet${index}` as never));
  const steps = [1, 2, 3].map((index) => ({
    title: t(`home.how.step${index}.title` as never),
    body: t(`home.how.step${index}.body` as never),
  }));

  return (
    <div>
      <section className="border-b border-line bg-sand py-14">
        <div className="container-page grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-petrol-500">{t("home.guides.eyebrow")}</p>
            <h1 className="mt-3 text-3xl font-semibold leading-tight text-petrol-900 sm:text-4xl">{t("home.guides.title")}</h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-700">{t("home.guides.body")}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href={`/${locale}/register/guide`} size="lg">
                {t("nav.joinAsGuide")}
              </ButtonLink>
              <ButtonLink href={`/${locale}/pricing`} variant="outline" size="lg">
                {t("home.pricing.cta")}
              </ButtonLink>
            </div>
          </div>
          <ul className="space-y-3 rounded-2xl border border-petrol-200 bg-white p-6">
            {bullets.map((bullet) => (
              <li key={bullet} className="flex gap-3 text-sm text-slate-700">
                <span className="mt-0.5 text-petrol-500" aria-hidden="true">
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
          <SectionHeading title={t("how.forGuides")} description={t("how.subtitle")} />
          <ol className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            {[1, 2, 3, 4, 5].map((index) => (
              <li key={index} className="rounded-xl border border-line bg-white p-5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-turquoise-500 text-sm font-semibold text-petrol-950">
                  {index}
                </span>
                <h2 className="mt-3 text-sm font-semibold text-petrol-900">{t(`how.guide.step${index}.title` as never)}</h2>
                <p className="mt-1 text-sm text-muted">{t(`how.guide.step${index}.body` as never)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-y border-line bg-petrol-950 py-12 text-white">
        <div className="container-page grid gap-6 md:grid-cols-3">
          <div>
            <h2 className="text-lg font-semibold text-white">{t("pricing.guideFreeNote")}</h2>
            <p className="mt-2 text-sm text-petrol-100">{t("home.faq.1.a")}</p>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">{t("home.benefits.2.title")}</h2>
            <p className="mt-2 text-sm text-petrol-100">{t("home.benefits.2.body")}</p>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">{t("home.benefits.5.title")}</h2>
            <p className="mt-2 text-sm text-petrol-100">{t("home.benefits.5.body")}</p>
          </div>
        </div>
      </section>

      <section className="py-12">
        <div className="container-page">
          <SectionHeading title={t("home.how.title")} />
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
          <div className="mt-8 text-center">
            <ButtonLink href={`/${locale}/register/guide`} size="lg">
              {t("home.guides.cta")}
            </ButtonLink>
          </div>
        </div>
      </section>
    </div>
  );
}
