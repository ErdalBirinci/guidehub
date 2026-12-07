import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { ButtonLink, SectionHeading } from "@/components/ui/primitives";

export const metadata = { title: "About GuideHub" };

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  return (
    <div>
      <section className="border-b border-line bg-sand py-14">
        <div className="container-page max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-petrol-500">{t("brand.name")}.fi</p>
          <h1 className="mt-3 text-3xl font-semibold text-petrol-900 sm:text-4xl">{t("about.title")}</h1>
          <p className="mt-4 text-lg leading-relaxed text-slate-700">{t("about.lead")}</p>
        </div>
      </section>

      <section className="py-12">
        <div className="container-page grid gap-8 lg:grid-cols-3">
          <div>
            <h2 className="text-lg font-semibold text-petrol-900">{t("about.mission.title")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t("about.mission.body")}</p>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-petrol-900">{t("about.approach.title")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t("about.approach.body")}</p>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-petrol-900">{t("about.markets.title")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t("about.markets.body")}</p>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-white py-12">
        <div className="container-page">
          <SectionHeading title={t("about.values.title")} />
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((index) => (
              <div key={index} className="rounded-xl border border-line bg-sand/50 p-5">
                <h3 className="text-sm font-semibold text-petrol-900">{t(`about.values.${index}.title` as never)}</h3>
                <p className="mt-1 text-sm text-muted">{t(`about.values.${index}.body` as never)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-12">
        <div className="container-page grid gap-6 rounded-2xl border border-line bg-sand p-8 md:grid-cols-[1.4fr_0.6fr] md:items-center">
          <div>
            <h2 className="text-xl font-semibold text-petrol-900">{t("home.cta.title")}</h2>
            <p className="mt-2 text-sm text-muted">{t("home.cta.body")}</p>
          </div>
          <div className="flex flex-wrap gap-3 md:justify-end">
            <ButtonLink href={`/${locale}/register/guide`} size="sm">
              {t("home.cta.guide")}
            </ButtonLink>
            <ButtonLink href={`/${locale}/register/agency`} variant="secondary" size="sm">
              {t("home.cta.agency")}
            </ButtonLink>
          </div>
        </div>
      </section>
    </div>
  );
}
