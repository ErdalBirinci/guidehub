import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { ButtonLink, SectionHeading } from "@/components/ui/primitives";

export const metadata = { title: "How it works" };

export default async function HowItWorksPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const agencySteps = [1, 2, 3, 4, 5].map((index) => ({
    title: t(`how.agency.step${index}.title` as never),
    body: t(`how.agency.step${index}.body` as never),
  }));
  const guideSteps = [1, 2, 3, 4, 5].map((index) => ({
    title: t(`how.guide.step${index}.title` as never),
    body: t(`how.guide.step${index}.body` as never),
  }));

  return (
    <div>
      <section className="border-b border-line bg-sand py-12">
        <div className="container-page">
          <SectionHeading eyebrow={t("nav.howItWorks")} title={t("how.title")} description={t("how.subtitle")} />
        </div>
      </section>

      <section className="py-12">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-2xl font-semibold text-petrol-900">{t("how.forAgencies")}</h2>
            <ButtonLink href={`/${locale}/register/agency`} variant="secondary" size="sm">
              {t("nav.joinAsAgency")}
            </ButtonLink>
          </div>
          <ol className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            {agencySteps.map((step, index) => (
              <li key={step.title} className="rounded-xl border border-line bg-white p-5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-petrol-800 text-sm font-semibold text-white">
                  {index + 1}
                </span>
                <h3 className="mt-3 text-sm font-semibold text-petrol-900">{step.title}</h3>
                <p className="mt-1 text-sm text-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-y border-line bg-petrol-950 py-12 text-white">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-2xl font-semibold text-white">{t("how.forGuides")}</h2>
            <ButtonLink href={`/${locale}/register/guide`} size="sm">
              {t("nav.joinAsGuide")}
            </ButtonLink>
          </div>
          <ol className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            {guideSteps.map((step, index) => (
              <li key={step.title} className="rounded-xl border border-white/15 bg-petrol-900 p-5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-turquoise-500 text-sm font-semibold text-petrol-950">
                  {index + 1}
                </span>
                <h3 className="mt-3 text-sm font-semibold text-white">{step.title}</h3>
                <p className="mt-1 text-sm text-petrol-100">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="py-12">
        <div className="container-page grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-line bg-white p-5">
            <h3 className="text-sm font-semibold text-petrol-900">{t("home.trust.item1.title")}</h3>
            <p className="mt-1 text-sm text-muted">{t("home.trust.item1.body")}</p>
          </div>
          <div className="rounded-xl border border-line bg-white p-5">
            <h3 className="text-sm font-semibold text-petrol-900">{t("home.benefits.3.title")}</h3>
            <p className="mt-1 text-sm text-muted">{t("home.benefits.3.body")}</p>
          </div>
          <div className="rounded-xl border border-line bg-white p-5">
            <h3 className="text-sm font-semibold text-petrol-900">{t("home.benefits.6.title")}</h3>
            <p className="mt-1 text-sm text-muted">{t("home.benefits.6.body")}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
