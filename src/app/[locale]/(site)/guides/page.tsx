import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { searchGuides } from "@/lib/queries/guides";
import { getCities, getCountries, getExpertiseCategories, getLanguages } from "@/lib/queries/reference";
import { getCurrentUser } from "@/lib/auth/session";
import { allParams, booleanParam, buildQueryString, firstParam, numberParam } from "@/lib/search-params";
import { GuideCard } from "@/components/domain/guide-card";
import { SearchFilters } from "@/components/domain/search-filters";
import { EmptyState, Pagination } from "@/components/ui/primitives";
import { saveSearchAction } from "@/lib/actions/collaboration";
import { ActionForm, Field } from "@/components/ui/form";
import { Input } from "@/components/ui/primitives";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return { title: "Find a guide" };
  return {
    title: "Find a guide",
    alternates: {
      canonical: `/${locale}/guides`,
      languages: {
        en: "/en/guides",
        tr: "/tr/guides",
        "x-default": "/en/guides",
      },
    },
  };
}

export default async function GuideSearchPage({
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

  const selected = {
    country: firstParam(query, "country"),
    city: firstParam(query, "city"),
    languages: allParams(query, "languages"),
    expertise: allParams(query, "expertise"),
    startDate: firstParam(query, "startDate"),
    endDate: firstParam(query, "endDate"),
    budget: numberParam(query, "budget"),
    guideType: firstParam(query, "guideType"),
    minRating: numberParam(query, "minRating"),
    verifiedOnly: booleanParam(query, "verified"),
    availableOnly: booleanParam(query, "available"),
    sort: firstParam(query, "sort"),
    q: firstParam(query, "q"),
  };

  const [results, countries, cities, languages, expertise, user] = await Promise.all([
    searchGuides(
      {
        country: selected.country,
        city: selected.city,
        languages: selected.languages,
        expertise: selected.expertise,
        startDate: selected.startDate,
        endDate: selected.endDate,
        budget: selected.budget,
        guideType: selected.guideType,
        minRating: selected.minRating,
        verifiedOnly: selected.verifiedOnly,
        availableOnly: selected.availableOnly,
        sort: selected.sort,
        q: selected.q,
        page: numberParam(query, "page") ?? 1,
      },
      locale,
    ),
    getCountries(),
    getCities(),
    getLanguages(),
    getExpertiseCategories(),
    getCurrentUser(),
  ]);

  const activeFilters =
    selected.languages.length +
    selected.expertise.length +
    (selected.country ? 1 : 0) +
    (selected.city ? 1 : 0) +
    (selected.startDate ? 1 : 0) +
    (selected.budget ? 1 : 0) +
    (selected.guideType ? 1 : 0) +
    (selected.minRating ? 1 : 0) +
    (selected.verifiedOnly ? 1 : 0) +
    (selected.availableOnly ? 1 : 0);

  const queryForSave = JSON.stringify({
    country: selected.country,
    city: selected.city,
    languages: selected.languages,
    expertise: selected.expertise,
    budget: selected.budget,
    guideType: selected.guideType,
    verifiedOnly: selected.verifiedOnly,
  });

  return (
    <div className="container-page py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-petrol-900 sm:text-3xl">{t("search.title")}</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-muted">{t("search.subtitle")}</p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
        <aside className="lg:sticky lg:top-20">
          <SearchFilters
            locale={locale}
            t={t}
            data={{ countries, cities, languages, expertise }}
            selected={selected}
            action={`/${locale}/guides`}
            resetHref={`/${locale}/guides`}
          />
        </aside>

        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-petrol-900">
                {results.total === 1 ? t("search.resultsOne") : t("search.results", { count: results.total })}
              </p>
              {activeFilters > 0 ? (
                <p className="text-xs text-muted">{t("search.filtersActive", { count: activeFilters })}</p>
              ) : null}
            </div>
            <p className="max-w-md text-right text-[0.6875rem] leading-relaxed text-muted">{t("search.relevanceNote")}</p>
          </div>

          {results.items.length === 0 ? (
            <EmptyState
              title={t("search.noResults.title")}
              description={t("search.noResults.body")}
              action={
                <Link href={`/${locale}/guides`} className="text-sm font-semibold text-petrol-800 underline">
                  {t("action.resetFilters")}
                </Link>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {results.items.map((guide) => (
                <GuideCard
                  key={guide.id}
                  locale={locale}
                  t={t}
                  showScore={!selected.sort || selected.sort === "relevance"}
                  showAvailability
                  guide={{
                    id: guide.id,
                    name: guide.displayName,
                    headline: guide.headline,
                    guideType: guide.guideType,
                    city: guide.baseCity,
                    countryCode: guide.countryCode,
                    languages: guide.languages.map((language) => language.nameNative),
                    rating: guide.rating,
                    dailyRateCents: guide.dailyRateCents,
                    verificationStatus: guide.verificationStatus,
                    badges: guide.badges,
                    featured: guide.featured,
                    availableForDates: guide.availableForDates,
                    score: guide.score,
                    photoFileId: guide.photoFileId,
                    demoData: guide.demoData,
                  }}
                />
              ))}
            </div>
          )}

          <div className="mt-8">
            <Pagination
              page={results.page}
              totalPages={results.totalPages}
              labels={{ previous: t("pagination.previous"), next: t("pagination.next"), page: t("label.page") }}
              buildHref={(page) => `/${locale}/guides${buildQueryString(query, { page })}`}
            />
          </div>

          {user && user.role === "AGENCY" ? (
            <div className="mt-8 rounded-xl border border-line bg-sand/60 p-5">
              <h2 className="text-sm font-semibold text-petrol-900">{t("search.save")}</h2>
              <div className="mt-3 max-w-md">
                <ActionForm action={saveSearchAction} locale={locale} submitLabel={t("action.save")} submitVariant="secondary" submitSize="sm" hidden={{ query: queryForSave }}>
                  <Field label={t("search.savedName")} name="name" required>
                    <Input id="name" name="name" placeholder="Helsinki German guides" required />
                  </Field>
                </ActionForm>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
