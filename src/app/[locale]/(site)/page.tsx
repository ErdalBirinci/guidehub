import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { getCities, getCountries, getLanguages, getPlans } from "@/lib/queries/reference";
import { getFeaturedGuides, getPlatformCounts } from "@/lib/queries/guides";
import { getSettings } from "@/lib/settings";
import { SectionHeading, Badge, ButtonLink, Stars } from "@/components/ui/primitives";
import { GuideCard } from "@/components/domain/guide-card";
import { formatMoney } from "@/lib/money";

const DESTINATION_IMAGES = [
  { slug: "helsinki", image: "/images/destination-helsinki.jpg" },
  { slug: "rovaniemi", image: "/images/destination-rovaniemi.jpg" },
  { slug: "tallinn", image: "/images/destination-tallinn.jpg" },
  { slug: "istanbul", image: "/images/destination-istanbul.jpg" },
] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return {
    alternates: {
      canonical: `/${locale}`,
      languages: { en: "/en", tr: "/tr", "x-default": "/en" },
    },
  };
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const [countries, cities, languages, counts, featured, plans, settings] = await Promise.all([
    getCountries(),
    getCities(),
    getLanguages(),
    getPlatformCounts(),
    getFeaturedGuides(3, locale),
    getPlans(),
    getSettings(),
  ]);

  const guidePlans = plans.filter((plan) => plan.audience === "GUIDE");
  const agencyPlans = plans.filter((plan) => plan.audience === "AGENCY");
  const promoCapacity = Number(settings["promotion.first200.capacity"] ?? 200);
  const destinations = DESTINATION_IMAGES.flatMap((entry) => {
    const city = cities.find((row) => row.slug === entry.slug);
    return city ? [{ ...entry, city }] : [];
  });

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-petrol-950 text-white">
        <Image
          src="/images/hero-helsinki.jpg"
          alt=""
          aria-hidden="true"
          fill
          priority
          sizes="100vw"
          className="select-none object-cover object-[65%_center]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-petrol-950/95 via-petrol-950/75 to-petrol-950/20"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-petrol-950/70 via-transparent to-petrol-950/25"
        />
        <div className="container-page relative grid gap-10 pb-14 pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:items-start lg:pb-20 lg:pt-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-3 py-1 text-xs font-medium text-turquoise-200">
              <span className="h-1.5 w-1.5 rounded-full bg-turquoise-400" aria-hidden="true" />
              {t("home.hero.eyebrow")}
            </p>
            <h1 className="mt-5 max-w-2xl text-3xl font-bold leading-[1.1] text-white sm:text-4xl lg:text-[2.9rem]">
              {t("home.hero.title")}
            </h1>
            <p className="mt-4 max-w-xl text-[0.975rem] leading-relaxed text-petrol-100">
              {t("home.hero.subtitle")}
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <ButtonLink href={`/${locale}/guides`} size="lg">
                {t("home.hero.primaryCta")}
              </ButtonLink>
              <ButtonLink href={`/${locale}/register/guide`} size="lg" variant="onDark">
                {t("home.hero.secondaryCta")}
              </ButtonLink>
            </div>

            <ul className="mt-7 flex flex-col gap-2 text-sm text-petrol-100 sm:flex-row sm:flex-wrap sm:gap-x-5">
              {[t("home.hero.trust1"), t("home.hero.trust2"), t("home.hero.trust3")].map((item) => (
                <li key={item} className="inline-flex items-center gap-2">
                  <span className="text-turquoise-400" aria-hidden="true">
                    ✓
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Search panel */}
          <div className="rounded-2xl border border-white/15 bg-white p-5 shadow-[var(--shadow-raised)] sm:p-6">
            <h2 className="text-lg font-semibold text-petrol-900">{t("home.search.title")}</h2>
            <form action={`/${locale}/guides`} method="get" className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="home-city" className="mb-1 block text-xs font-semibold text-petrol-900">
                  {t("home.search.destination")}
                </label>
                <select
                  id="home-city"
                  name="city"
                  defaultValue=""
                  className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm focus:border-petrol-400 focus:ring-2 focus:ring-petrol-100"
                >
                  <option value="">{t("home.search.anyDestination")}</option>
                  {countries.map((country) => (
                    <optgroup key={country.code} label={locale === "tr" ? country.nameTr : country.nameEn}>
                      {cities
                        .filter((city) => city.countryCode === country.code)
                        .map((city) => (
                          <option key={city.id} value={city.id}>
                            {locale === "tr" ? city.nameTr : city.nameEn}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="home-language" className="mb-1 block text-xs font-semibold text-petrol-900">
                    {t("home.search.language")}
                  </label>
                  <select
                    id="home-language"
                    name="languages"
                    defaultValue=""
                    className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="">{t("home.search.anyLanguage")}</option>
                    {languages.map((language) => (
                      <option key={language.code} value={language.code}>
                        {language.nameNative}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="home-date" className="mb-1 block text-xs font-semibold text-petrol-900">
                    {t("home.search.date")}
                  </label>
                  <input
                    id="home-date"
                    type="date"
                    name="startDate"
                    className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="home-budget" className="mb-1 block text-xs font-semibold text-petrol-900">
                  {t("home.search.budget")}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="home-budget"
                    type="number"
                    name="budget"
                    min={50}
                    step={10}
                    placeholder="350"
                    className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm"
                  />
                  <span className="text-sm text-muted">EUR</span>
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-orange-500 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-orange-600"
              >
                {t("home.search.submit")}
              </button>
            </form>
            <p className="mt-3 text-center text-xs text-muted">
              {counts.guides} {t("home.hero.statGuides")} · {counts.cities} {t("home.hero.statDestinations")} ·{" "}
              {counts.languages} {t("home.hero.statLanguages")}
            </p>
          </div>
        </div>
      </section>

      {/* Value propositions */}
      <section className="py-16 lg:py-20">
        <div className="container-page grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-line bg-white p-7 shadow-[var(--shadow-card)]">
            <div className="relative -mx-7 -mt-7 mb-6 aspect-[16/9] overflow-hidden rounded-t-2xl bg-sand">
              <Image
                src="/images/for-agencies.jpg"
                alt={t("home.agencies.imageAlt")}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-petrol-500">
              {t("home.agencies.eyebrow")}
            </p>
            <h2 className="mt-2 text-2xl font-semibold">{t("home.agencies.title")}</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">{t("home.agencies.body")}</p>
            <ul className="mt-5 space-y-2.5">
              {[
                t("home.agencies.bullet1"),
                t("home.agencies.bullet2"),
                t("home.agencies.bullet3"),
                t("home.agencies.bullet4"),
              ].map((item) => (
                <li key={item} className="flex gap-2.5 text-sm text-slate-700">
                  <span className="mt-0.5 text-petrol-500" aria-hidden="true">
                    ✓
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <div className="mt-6">
              <ButtonLink href={`/${locale}/for-agencies`} variant="secondary">
                {t("home.agencies.cta")}
              </ButtonLink>
            </div>
          </div>

          <div className="rounded-2xl border border-petrol-800 bg-petrol-900 p-7 text-white">
            <div className="relative -mx-7 -mt-7 mb-6 aspect-[16/9] overflow-hidden rounded-t-2xl bg-petrol-800">
              <Image
                src="/images/for-guides.jpg"
                alt={t("home.guides.imageAlt")}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-turquoise-300">
              {t("home.guides.eyebrow")}
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-white">{t("home.guides.title")}</h2>
            <p className="mt-3 text-sm leading-relaxed text-petrol-100">{t("home.guides.body")}</p>
            <ul className="mt-5 space-y-2.5">
              {[
                t("home.guides.bullet1"),
                t("home.guides.bullet2"),
                t("home.guides.bullet3"),
                t("home.guides.bullet4"),
              ].map((item) => (
                <li key={item} className="flex gap-2.5 text-sm text-petrol-50">
                  <span className="mt-0.5 text-turquoise-400" aria-hidden="true">
                    ✓
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <div className="mt-6">
              <ButtonLink href={`/${locale}/register/guide`} className="bg-orange-500 hover:bg-orange-600">
                {t("home.guides.cta")}
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

      {/* Destinations */}
      <section className="border-t border-line bg-white py-16 lg:py-20">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow={t("home.destinations.eyebrow")}
              title={t("home.destinations.title")}
              description={t("home.destinations.body")}
            />
            <ButtonLink href={`/${locale}/guides`} variant="outline">
              {t("home.destinations.cta")}
            </ButtonLink>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {destinations.map(({ city, image }) => {
              const name = locale === "tr" ? city.nameTr : city.nameEn;
              const country = locale === "tr" ? city.country.nameTr : city.country.nameEn;
              return (
                <Link
                  key={city.id}
                  href={`/${locale}/guides?city=${city.id}`}
                  className="group relative overflow-hidden rounded-xl border border-line shadow-[var(--shadow-card)]"
                >
                  <div className="relative aspect-[4/3]">
                    <Image
                      src={image}
                      alt={t("home.destinations.imageAlt", { city: name })}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-petrol-950/90 via-petrol-950/25 to-transparent"
                    />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-4">
                    <p className="text-base font-semibold text-white">{name}</p>
                    <p className="text-xs text-petrol-200">{country}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Comparison */}
      <section className="border-y border-line bg-sand py-16 lg:py-20">
        <div className="container-page">
          <SectionHeading eyebrow={t("home.compare.eyebrow")} title={t("home.compare.title")} />
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-line bg-white p-6">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                {t("home.compare.traditional")}
              </h3>
              <ul className="mt-4 space-y-3">
                {[1, 2, 3, 4, 5].map((index) => (
                  <li key={index} className="flex gap-3 text-sm text-slate-600">
                    <span aria-hidden="true" className="text-slate-400">
                      ×
                    </span>
                    {t(`home.compare.traditional${index}` as never)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-petrol-200 bg-white p-6 ring-1 ring-petrol-100">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-petrol-700">
                {t("home.compare.guidehub")}
              </h3>
              <ul className="mt-4 space-y-3">
                {[1, 2, 3, 4, 5].map((index) => (
                  <li key={index} className="flex gap-3 text-sm text-slate-700">
                    <span aria-hidden="true" className="text-emerald-600">
                      ✓
                    </span>
                    {t(`home.compare.guidehub${index}` as never)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section className="py-16 lg:py-20">
        <div className="container-page">
          <SectionHeading eyebrow={t("home.benefits.eyebrow")} title={t("home.benefits.title")} />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((index) => (
              <div key={index} className="rounded-xl border border-line bg-white p-5">
                <h3 className="text-base font-semibold text-petrol-900">
                  {t(`home.benefits.${index}.title` as never)}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  {t(`home.benefits.${index}.body` as never)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-line bg-sand py-16 lg:py-20">
        <div className="container-page">
          <SectionHeading eyebrow={t("home.how.eyebrow")} title={t("home.how.title")} />
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((index) => (
              <li key={index} className="rounded-xl border border-line bg-white p-5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-petrol-800 text-sm font-semibold text-white">
                  {index}
                </span>
                <h3 className="mt-3 text-base font-semibold text-petrol-900">
                  {t(`home.how.step${index}.title` as never)}
                </h3>
                <p className="mt-1 text-sm text-muted">{t(`home.how.step${index}.body` as never)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Featured guides */}
      <section className="py-16 lg:py-20">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow={t("home.featured.eyebrow")}
              title={t("home.featured.title")}
              description={t("home.featured.body")}
            />
            <ButtonLink href={`/${locale}/guides`} variant="outline">
              {t("home.featured.viewAll")}
            </ButtonLink>
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {featured.map(({ record, rating }) => (
              <GuideCard
                key={record.id}
                locale={locale}
                t={t}
                guide={{
                  id: record.id,
                  name: record.displayName,
                  headline: record.headline,
                  guideType: record.guideType,
                  city: record.baseCity?.nameEn ?? null,
                  countryCode: record.baseCity?.countryCode ?? null,
                  languages: record.languages.map((l) => l.language.nameNative),
                  rating,
                  dailyRateCents: record.dailyRateCents,
                  verificationStatus: record.verificationStatus,
                  badges: record.badges,
                  featured: Boolean(record.featuredUntil && record.featuredUntil > new Date()),
                  photoFileId: record.photoFileId,
                  demoData: record.demoData,
                }}
              />
            ))}
          </div>
          <p className="mt-4 text-xs text-muted">{t("home.featured.demo")}</p>
        </div>
      </section>

      {/* Pricing */}
      <section className="border-y border-line bg-petrol-950 py-16 text-white lg:py-20">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow={t("home.pricing.eyebrow")}
              title={t("home.pricing.title")}
              description={t("home.pricing.body")}
              tone="dark"
            />
            <ButtonLink href={`/${locale}/pricing`} variant="onDark">
              {t("home.pricing.cta")}
            </ButtonLink>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[...guidePlans, ...agencyPlans].map((plan) => (
              <div
                key={plan.id}
                className={`rounded-xl border p-5 ${
                  plan.priceMonthlyCents > 0
                    ? "border-turquoise-500/40 bg-petrol-900"
                    : "border-white/15 bg-petrol-900/60"
                }`}
              >
                <p className="text-xs uppercase tracking-wide text-petrol-300">
                  {plan.audience === "GUIDE" ? t("pricing.guidePlans") : t("pricing.agencyPlans")}
                </p>
                <h3 className="mt-1 text-lg font-semibold text-white">
                  {locale === "tr" ? plan.nameTr : plan.nameEn}
                </h3>
                <p className="mt-3 text-2xl font-bold text-white">
                  {plan.priceMonthlyCents === 0 ? t("label.free") : formatMoney(plan.priceMonthlyCents, locale)}
                  {plan.priceMonthlyCents > 0 ? (
                    <span className="ml-1 text-xs font-normal text-petrol-300">/ {t("label.perMonth")}</span>
                  ) : null}
                </p>
                {plan.commissionRateBp !== null ? (
                  <p className="mt-1 text-xs text-turquoise-300">
                    {t("agency.subscription.commissionRate")}: {(plan.commissionRateBp / 100).toFixed(0)}%
                  </p>
                ) : null}
                <p className="mt-3 text-xs leading-relaxed text-petrol-200">
                  {locale === "tr" ? plan.descriptionTr : plan.descriptionEn}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-xl border border-turquoise-500/30 bg-petrol-900/70 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-white">{t("pricing.promo.title")}</h3>
                <p className="mt-1 max-w-2xl text-sm text-petrol-100">
                  {t("pricing.promo.body", { capacity: promoCapacity })}
                </p>
              </div>
              <Badge tone="orange">{t("pricing.promo.terms")}</Badge>
            </div>
          </div>
          <p className="mt-4 text-xs text-petrol-300">{t("home.pricing.note")}</p>
        </div>
      </section>

      {/* Trust */}
      <section className="py-16 lg:py-20">
        <div className="container-page grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
          <SectionHeading eyebrow={t("home.trust.eyebrow")} title={t("home.trust.title")} description={t("home.trust.body")} />
          <div className="grid gap-4 sm:grid-cols-3">
            {[1, 2, 3].map((index) => (
              <div key={index} className="rounded-xl border border-line bg-sand/60 p-5">
                <h3 className="text-sm font-semibold text-petrol-900">
                  {t(`home.trust.item${index}.title` as never)}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  {t(`home.trust.item${index}.body` as never)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials — illustrative, clearly labelled */}
      <section className="border-y border-line bg-sand py-16 lg:py-20">
        <div className="container-page">
          <SectionHeading eyebrow={t("home.testimonials.eyebrow")} title={t("home.testimonials.title")} />
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {[1, 2].map((index) => (
              <figure key={index} className="rounded-xl border border-line bg-white p-6">
                <Stars rating={5} />
                <blockquote className="mt-3 text-[0.975rem] leading-relaxed text-slate-700">
                  “{t(`home.testimonials.${index}.quote` as never)}”
                </blockquote>
                <figcaption className="mt-4 text-sm">
                  <span className="font-semibold text-petrol-900">
                    {t(`home.testimonials.${index}.author` as never)}
                  </span>
                  <span className="block text-xs text-muted">{t(`home.testimonials.${index}.org` as never)}</span>
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-4 max-w-3xl rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            {t("home.testimonials.disclaimer")}
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-16 lg:py-20">
        <div className="container-page grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <SectionHeading title={t("home.faq.title")} eyebrow={t("faq.subtitle")} />
          <div className="divide-y divide-line rounded-xl border border-line bg-white">
            {[1, 2, 3, 4, 5, 6].map((index) => (
              <details key={index} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-petrol-900 [&::-webkit-details-marker]:hidden">
                  {t(`home.faq.${index}.q` as never)}
                  <span className="text-muted transition-transform group-open:rotate-45" aria-hidden="true">
                    +
                  </span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-muted">{t(`home.faq.${index}.a` as never)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="pb-20">
        <div className="container-page">
          <div className="relative isolate overflow-hidden rounded-2xl bg-petrol-800 p-8 text-center sm:p-12">
            <Image
              src="/images/cta-archipelago.jpg"
              alt=""
              aria-hidden="true"
              fill
              sizes="100vw"
              className="-z-10 object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10 bg-gradient-to-t from-petrol-950/95 via-petrol-950/80 to-petrol-900/60"
            />
            <h2 className="text-2xl font-semibold text-white sm:text-3xl">{t("home.cta.title")}</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-petrol-100">{t("home.cta.body")}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <ButtonLink href={`/${locale}/register/guide`} size="lg">
                {t("home.cta.guide")}
              </ButtonLink>
              <ButtonLink href={`/${locale}/register/agency`} variant="onDark" size="lg">
                {t("home.cta.agency")}
              </ButtonLink>
            </div>
            <p className="mt-5 text-xs text-petrol-300">
              <Link href={`/${locale}/how-it-works`} className="underline underline-offset-2 hover:text-white">
                {t("nav.howItWorks")}
              </Link>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
