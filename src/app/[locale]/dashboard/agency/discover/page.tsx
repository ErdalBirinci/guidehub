import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { searchGuides, getGuideRatings, type GuideSearchItem } from "@/lib/queries/guides";
import { getCities, getCountries, getExpertiseCategories, getLanguages } from "@/lib/queries/reference";
import { buildQueryString, firstParam, allParams, numberParam, booleanParam } from "@/lib/search-params";
import { busyAssignmentRanges, guideAvailabilityVerdict } from "@/lib/queries/availability";
import { parseDateOnly, todayUtc } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { GUIDE_TYPE_KEYS, statusLabel } from "@/lib/status";
import { toggleFavoriteAction, sendFirstMessageAction, inviteGuideAction } from "@/lib/actions/agency";
import { PageHeader } from "@/components/layout/site-chrome";
import {
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  Input,
  Pagination,
  Select,
  Stars,
  Table,
  Td,
  Textarea,
  Th,
} from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";

export const metadata: Metadata = { title: "Find guides" };

type RawParams = Record<string, string | string[] | undefined>;

export default async function AgencyDiscoverPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<RawParams>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const ctx = await requireAgency(locale);
  const sp = await searchParams;

  const filters = {
    country: firstParam(sp, "country"),
    city: firstParam(sp, "city"),
    languages: allParams(sp, "languages"),
    startDate: firstParam(sp, "startDate"),
    endDate: firstParam(sp, "endDate"),
    budget: numberParam(sp, "budget"),
    guideType: firstParam(sp, "guideType"),
    expertise: allParams(sp, "expertise"),
    minRating: numberParam(sp, "minRating"),
    verifiedOnly: booleanParam(sp, "verifiedOnly"),
    availableOnly: booleanParam(sp, "availableOnly"),
    sort: firstParam(sp, "sort"),
    page: numberParam(sp, "page") ?? 1,
    q: firstParam(sp, "q"),
  };

  const compareIds = (firstParam(sp, "compare") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .filter((value, index, array) => array.indexOf(value) === index)
    .slice(0, 4);

  const [results, countries, cities, languages, expertise, favorites, openListings, compareRecords] =
    await Promise.all([
      searchGuides(filters, locale),
      getCountries(),
      getCities(),
      getLanguages(),
      getExpertiseCategories(),
      prisma.favorite.findMany({
        where: { agencyId: ctx.agencyId },
        select: { guideProfileId: true },
      }),
      prisma.jobListing.findMany({
        where: {
          agencyId: ctx.agencyId,
          status: "PUBLISHED",
          deletedAt: null,
          applicationDeadline: { gte: todayUtc() },
        },
        select: { id: true, title: true },
        orderBy: { startDate: "asc" },
        take: 30,
      }),
      compareIds.length > 0
        ? prisma.guideProfile.findMany({
            where: { id: { in: compareIds }, isPublic: true, user: { status: "ACTIVE", deletedAt: null } },
            include: {
              baseCity: true,
              languages: { include: { language: true } },
              expertise: { include: { category: true } },
              availability: true,
              availabilityRules: true,
              assignments: busyAssignmentRanges,
            },
          })
        : Promise.resolve([]),
    ]);

  const favoriteIds = new Set(favorites.map((favorite) => favorite.guideProfileId));
  const compareRatings = await getGuideRatings(compareRecords.map((record) => record.id));

  // Privacy-conscious first-party counter, no third-party tracking.
  try {
    await prisma.analyticsEvent.create({
      data: {
        type: "agency.guide_search",
        userId: ctx.user.id,
        metadata: {
          resultCount: results.total,
          filters: {
            country: filters.country ?? null,
            city: filters.city ?? null,
            languages: filters.languages,
            guideType: filters.guideType ?? null,
            budget: filters.budget ?? null,
          },
        },
      },
    });
  } catch {
    // Analytics must never break the page.
  }

  const baseParams: RawParams = {
    country: filters.country,
    city: filters.city,
    languages: filters.languages,
    startDate: filters.startDate,
    endDate: filters.endDate,
    budget: filters.budget !== undefined ? String(filters.budget) : undefined,
    guideType: filters.guideType,
    expertise: filters.expertise,
    minRating: filters.minRating !== undefined ? String(filters.minRating) : undefined,
    verifiedOnly: filters.verifiedOnly ? "1" : undefined,
    availableOnly: filters.availableOnly ? "1" : undefined,
    sort: filters.sort,
    q: filters.q,
    compare: compareIds.length > 0 ? compareIds.join(",") : undefined,
  };

  const currentPath = `/${locale}/dashboard/agency/discover${buildQueryString(baseParams, { page: filters.page })}`;
  const discoverHref = (override: Record<string, string | number | undefined>) =>
    `/${locale}/dashboard/agency/discover${buildQueryString(baseParams, override)}`;

  const compareHref = (guideId: string) => {
    const next = compareIds.includes(guideId)
      ? compareIds.filter((id) => id !== guideId)
      : [...compareIds, guideId].slice(0, 4);
    return discoverHref({ compare: next.length > 0 ? next.join(",") : undefined });
  };

  const start = parseDateOnly(filters.startDate ?? "");
  const end = parseDateOnly(filters.endDate ?? "") ?? start;

  return (
    <div className="space-y-6">
      <PageHeader title={t("agency.discover.title")} description={t("agency.discover.subtitle")}>
        <ButtonLink href={`/${locale}/dashboard/agency/favorites`} variant="outline">
          {t("agency.discover.viewSaved")}
        </ButtonLink>
      </PageHeader>

      {compareIds.length > 0 ? (
        <Card className="border-petrol-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
            <h2 className="text-sm font-semibold text-petrol-900">
              {t("agency.discover.compareTable", { count: compareRecords.length })}
            </h2>
            <div className="flex items-center gap-3">
              {compareIds.length < 2 ? (
                <span className="text-xs text-muted">{t("agency.discover.compareHelp")}</span>
              ) : null}
              <Link
                href={discoverHref({ compare: undefined, page: undefined })}
                className="text-xs font-semibold text-petrol-700 hover:underline"
              >
                {t("agency.discover.clearCompare")}
              </Link>
            </div>
          </div>
          {compareRecords.length >= 2 ? (
            <Table caption={t("agency.discover.compareTitle")}>
              <thead>
                <tr>
                  <Th>{t("label.guide")}</Th>
                  {compareRecords.map((guide) => (
                    <Th key={guide.id}>
                      <Link
                        href={`/${locale}/guides/${guide.id}`}
                        className="font-semibold normal-case text-petrol-800 hover:underline"
                      >
                        {guide.displayName}
                      </Link>
                    </Th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <Td className="text-muted">{t("agency.discover.rate")}</Td>
                  {compareRecords.map((guide) => (
                    <Td key={guide.id}>
                      {guide.dailyRateCents ? formatMoney(guide.dailyRateCents, locale) : t("search.noRate")}
                    </Td>
                  ))}
                </tr>
                <tr>
                  <Td className="text-muted">{t("label.rating")}</Td>
                  {compareRecords.map((guide) => {
                    const rating = compareRatings.get(guide.id);
                    return (
                      <Td key={guide.id}>
                        <Stars rating={rating?.average ?? null} count={rating?.count ?? 0} />
                      </Td>
                    );
                  })}
                </tr>
                <tr>
                  <Td className="text-muted">{t("label.experienceYears")}</Td>
                  {compareRecords.map((guide) => (
                    <Td key={guide.id}>{guide.yearsExperience ?? "—"}</Td>
                  ))}
                </tr>
                <tr>
                  <Td className="text-muted">{t("label.languages")}</Td>
                  {compareRecords.map((guide) => (
                    <Td key={guide.id}>
                      {guide.languages.map((language) => language.language.nameNative).join(", ") || "—"}
                    </Td>
                  ))}
                </tr>
                <tr>
                  <Td className="text-muted">{t("label.expertise")}</Td>
                  {compareRecords.map((guide) => (
                    <Td key={guide.id}>
                      {guide.expertise
                        .map((category) =>
                          locale === "tr" ? category.category.nameTr : category.category.nameEn,
                        )
                        .join(", ") || "—"}
                    </Td>
                  ))}
                </tr>
                <tr>
                  <Td className="text-muted">{t("label.status")}</Td>
                  {compareRecords.map((guide) => {
                    const status = statusLabel(t, guide.verificationStatus);
                    return (
                      <Td key={guide.id}>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </Td>
                    );
                  })}
                </tr>
                <tr>
                  <Td className="text-muted">{t("agency.discover.availabilityOn")}</Td>
                  {compareRecords.map((guide) => {
                    if (!start || !end) return <Td key={guide.id}>—</Td>;
                    const verdict = guideAvailabilityVerdict(guide, start, end);
                    return (
                      <Td key={guide.id}>
                        <Badge tone={verdict.available ? "success" : "warning"}>
                          {verdict.available ? t("label.available") : t("label.unavailable")}
                        </Badge>
                      </Td>
                    );
                  })}
                </tr>
              </tbody>
            </Table>
          ) : (
            <p className="px-5 py-4 text-sm text-muted">{t("agency.discover.compareHelp")}</p>
          )}
        </Card>
      ) : null}

      <div className="lg:grid lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-6">
        <aside>
          <details open className="rounded-xl border border-line bg-white lg:sticky lg:top-4">
            <summary className="cursor-pointer border-b border-line px-4 py-3 text-sm font-semibold text-petrol-900">
              {t("agency.discover.filters")}
            </summary>
            <form action={`/${locale}/dashboard/agency/discover`} method="get" className="space-y-4 p-4">
              {compareIds.length > 0 ? (
                <input type="hidden" name="compare" value={compareIds.join(",")} />
              ) : null}

              <div>
                <label htmlFor="q" className="mb-1 block text-xs font-semibold text-petrol-900">
                  {t("action.search")}
                </label>
                <Input id="q" name="q" defaultValue={filters.q ?? ""} placeholder={t("agency.discover.searchPlaceholder")} />
              </div>

              <div>
                <label htmlFor="country" className="mb-1 block text-xs font-semibold text-petrol-900">
                  {t("search.filters.country")}
                </label>
                <Select id="country" name="country" defaultValue={filters.country ?? ""}>
                  <option value="">{t("label.all")}</option>
                  {countries.map((country) => (
                    <option key={country.code} value={country.code}>
                      {locale === "tr" ? country.nameTr : country.nameEn}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label htmlFor="city" className="mb-1 block text-xs font-semibold text-petrol-900">
                  {t("search.filters.city")}
                </label>
                <Select id="city" name="city" defaultValue={filters.city ?? ""}>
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
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="startDate" className="mb-1 block text-xs font-semibold text-petrol-900">
                    {t("search.filters.dateFrom")}
                  </label>
                  <Input id="startDate" type="date" name="startDate" defaultValue={filters.startDate ?? ""} />
                </div>
                <div>
                  <label htmlFor="endDate" className="mb-1 block text-xs font-semibold text-petrol-900">
                    {t("search.filters.dateTo")}
                  </label>
                  <Input id="endDate" type="date" name="endDate" defaultValue={filters.endDate ?? ""} />
                </div>
              </div>

              <div>
                <label htmlFor="budget" className="mb-1 block text-xs font-semibold text-petrol-900">
                  {t("search.filters.budget")}
                </label>
                <Input id="budget" name="budget" type="number" min={50} step={10} defaultValue={filters.budget ?? ""} />
              </div>

              <div>
                <label htmlFor="guideType" className="mb-1 block text-xs font-semibold text-petrol-900">
                  {t("search.filters.guideType")}
                </label>
                <Select id="guideType" name="guideType" defaultValue={filters.guideType ?? ""}>
                  <option value="">{t("home.search.anyType")}</option>
                  {Object.entries(GUIDE_TYPE_KEYS).map(([value, key]) => (
                    <option key={value} value={value}>
                      {t(key)}
                    </option>
                  ))}
                </Select>
              </div>

              <fieldset>
                <legend className="mb-1 text-xs font-semibold text-petrol-900">{t("label.languages")}</legend>
                <div className="grid grid-cols-2 gap-1.5">
                  {languages.map((language) => (
                    <label key={language.code} className="flex items-center gap-1.5 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        name="languages"
                        value={language.code}
                        defaultChecked={filters.languages.includes(language.code)}
                        className="h-3.5 w-3.5 accent-petrol-700"
                      />
                      {language.nameNative}
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-1 text-xs font-semibold text-petrol-900">{t("label.expertise")}</legend>
                <div className="space-y-1">
                  {expertise.map((category) => (
                    <label key={category.id} className="flex items-center gap-1.5 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        name="expertise"
                        value={category.id}
                        defaultChecked={filters.expertise.includes(category.id)}
                        className="h-3.5 w-3.5 accent-petrol-700"
                      />
                      {locale === "tr" ? category.nameTr : category.nameEn}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div>
                <label htmlFor="minRating" className="mb-1 block text-xs font-semibold text-petrol-900">
                  {t("search.filters.minRating")}
                </label>
                <Select id="minRating" name="minRating" defaultValue={filters.minRating ?? ""}>
                  <option value="">{t("search.filters.anyRating")}</option>
                  <option value="3">3+</option>
                  <option value="4">4+</option>
                  <option value="4.5">4.5+</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    name="verifiedOnly"
                    value="1"
                    defaultChecked={filters.verifiedOnly}
                    className="h-3.5 w-3.5 accent-petrol-700"
                  />
                  {t("search.filters.verifiedOnly")}
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    name="availableOnly"
                    value="1"
                    defaultChecked={filters.availableOnly}
                    className="h-3.5 w-3.5 accent-petrol-700"
                  />
                  {t("search.filters.availableOnly")}
                </label>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <Button type="submit" size="sm">
                  {t("search.filters.apply")}
                </Button>
                <ButtonLink
                  href={`/${locale}/dashboard/agency/discover`}
                  variant="outline"
                  size="sm"
                >
                  {t("action.resetFilters")}
                </ButtonLink>
              </div>
              <p className="text-[0.6875rem] leading-relaxed text-muted">{t("agency.discover.filtersHint")}</p>
            </form>
          </details>
        </aside>

        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {results.total === 0
                ? t("empty.noResults")
                : t("agency.discover.resultsCount", { count: results.total })}
            </p>
            <form action={`/${locale}/dashboard/agency/discover`} method="get" className="flex items-center gap-2">
              {Object.entries(baseParams).map(([key, value]) => {
                if (key === "sort" || value === undefined) return null;
                if (Array.isArray(value)) {
                  return value.map((item) => <input key={`${key}-${item}`} type="hidden" name={key} value={item} />);
                }
                return <input key={key} type="hidden" name={key} value={value} />;
              })}
              <label htmlFor="sort" className="text-xs text-muted">
                {t("label.sortBy")}
              </label>
              <Select id="sort" name="sort" defaultValue={filters.sort ?? "relevance"} className="w-auto py-1.5 text-xs">
                <option value="relevance">{t("sort.relevance")}</option>
                <option value="price_asc">{t("sort.priceAsc")}</option>
                <option value="price_desc">{t("sort.priceDesc")}</option>
                <option value="rating">{t("sort.rating")}</option>
                <option value="experience">{t("sort.experience")}</option>
              </Select>
              <Button type="submit" variant="outline" size="sm">
                {t("search.filters.apply")}
              </Button>
            </form>
          </div>

          {results.items.length === 0 ? (
            <EmptyState
              title={t("empty.noGuides")}
              description={t("agency.discover.noResultsHint")}
              action={
                <ButtonLink href={`/${locale}/dashboard/agency/discover`} variant="outline">
                  {t("action.resetFilters")}
                </ButtonLink>
              }
            />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {results.items.map((guide) => (
                <li key={guide.id}>
                  <GuideResultCard
                    guide={guide}
                    locale={locale}
                    isFavorite={favoriteIds.has(guide.id)}
                    isComparing={compareIds.includes(guide.id)}
                    compareHref={compareHref(guide.id)}
                    currentPath={currentPath}
                    openListings={openListings}
                    t={t}
                  />
                </li>
              ))}
            </ul>
          )}

          <Pagination
            page={results.page}
            totalPages={results.totalPages}
            buildHref={(page) => discoverHref({ page })}
            labels={{
              previous: t("pagination.previous"),
              next: t("pagination.next"),
              page: t("label.page"),
            }}
          />
          <p className="text-xs text-muted">
            {t("search.relevanceNote")}
          </p>
        </div>
      </div>
    </div>
  );
}

function GuideResultCard({
  guide,
  locale,
  isFavorite,
  isComparing,
  compareHref,
  currentPath,
  openListings,
  t,
}: {
  guide: GuideSearchItem;
  locale: "en" | "tr";
  isFavorite: boolean;
  isComparing: boolean;
  compareHref: string;
  currentPath: string;
  openListings: { id: string; title: string }[];
  t: ReturnType<typeof getTranslator>;
}) {
  const typeKey = guide.guideType ? GUIDE_TYPE_KEYS[guide.guideType] : undefined;

  return (
    <article className="flex h-full flex-col rounded-xl border border-line bg-white p-4">
      <div className="flex items-start gap-3">
        <Avatar src={guide.photoFileId ? `/api/files/${guide.photoFileId}` : null} name={guide.displayName} size={48} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`/${locale}/guides/${guide.id}`}
              className="truncate text-sm font-semibold text-petrol-900 hover:underline"
            >
              {guide.displayName}
            </Link>
            {guide.verificationStatus === "APPROVED" ? (
              <Badge tone="success">✓ {t("label.verified")}</Badge>
            ) : null}
            {guide.featured ? <Badge tone="orange">{t("search.featured")}</Badge> : null}
          </div>
          <p className="mt-0.5 line-clamp-2 text-xs text-muted">{guide.headline ?? "—"}</p>
          <p className="mt-1 text-xs text-muted">
            {guide.baseCity ?? "—"}
            {typeKey ? ` · ${t(typeKey)}` : ""}
            {guide.yearsExperience ? ` · ${t("search.experience", { years: guide.yearsExperience })}` : ""}
          </p>
          <div className="mt-1">
            <Stars rating={guide.rating.average} count={guide.rating.count} />
          </div>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1">
        {guide.languages.slice(0, 5).map((language) => (
          <span
            key={language.code}
            className="rounded border border-line bg-sand px-1.5 py-0.5 text-[0.6875rem] text-slate-700"
          >
            {language.nameNative}
          </span>
        ))}
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-petrol-900">
            {guide.dailyRateCents ? formatMoney(guide.dailyRateCents, locale) : t("search.noRate")}
            {guide.dailyRateCents ? (
              <span className="ml-1 text-[0.6875rem] font-normal text-muted">/ {t("label.day")}</span>
            ) : null}
          </p>
          <p className="text-[0.6875rem] text-muted">{t("search.score", { score: guide.score })}</p>
          {guide.availableForDates !== null ? (
            <p
              className={`text-[0.6875rem] font-medium ${
                guide.availableForDates ? "text-emerald-700" : "text-amber-700"
              }`}
            >
              {guide.availableForDates ? t("search.availableOn") : t("search.unavailableOn")}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-2">
            <form action={toggleFavoriteAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="guideProfileId" value={guide.id} />
              <input type="hidden" name="returnTo" value={currentPath} />
              <button
                type="submit"
                className={`rounded-md border px-2 py-1 text-[0.6875rem] font-semibold ${
                  isFavorite
                    ? "border-petrol-300 bg-petrol-50 text-petrol-800"
                    : "border-line text-slate-600 hover:border-petrol-300"
                }`}
                aria-pressed={isFavorite}
              >
                {isFavorite ? `★ ${t("agency.discover.savedLabel")}` : `☆ ${t("agency.discover.saveFavorite")}`}
              </button>
            </form>
            <Link
              href={compareHref}
              className="rounded-md border border-line px-2 py-1 text-[0.6875rem] font-semibold text-slate-600 hover:border-petrol-300"
            >
              {isComparing ? t("agency.discover.removeCompare") : t("agency.discover.addCompare")}
            </Link>
          </div>
          <Link
            href={`/${locale}/guides/${guide.id}`}
            className="text-[0.6875rem] font-semibold text-petrol-700 hover:underline"
          >
            {t("action.viewProfile")}
          </Link>
        </div>
      </div>

      <details className="mt-3 border-t border-line pt-2">
        <summary className="cursor-pointer text-xs font-semibold text-petrol-700">
          {t("agency.discover.invite")}
        </summary>
        <div className="mt-3 space-y-3">
          {openListings.length > 0 ? (
            <ActionForm
              action={inviteGuideAction}
              locale={locale}
              submitLabel={t("action.invite")}
              submitSize="sm"
              hidden={{ guideProfileId: guide.id }}
            >
              <Field label={t("agency.discover.inviteSelectLabel")} name="listingId" required>
                <Select id="listingId" name="listingId" required>
                  {openListings.map((listing) => (
                    <option key={listing.id} value={listing.id}>
                      {listing.title}
                    </option>
                  ))}
                </Select>
              </Field>
            </ActionForm>
          ) : (
            <p className="text-xs text-muted">
              {t("agency.discover.noListings")}{" "}
              <Link href={`/${locale}/dashboard/agency/listings/new`} className="font-semibold text-petrol-700 underline">
                {t("action.newListing")}
              </Link>
            </p>
          )}

          <ActionForm
            action={sendFirstMessageAction}
            locale={locale}
            submitLabel={t("action.send")}
            submitSize="sm"
            hidden={{ guideProfileId: guide.id }}
          >
            <Field label={t("agency.discover.messageTitle", { name: guide.displayName })} name="body" required>
              <Textarea
                id="body"
                name="body"
                rows={3}
                minLength={10}
                maxLength={4000}
                required
                placeholder={t("agency.discover.messagePlaceholder")}
              />
            </Field>
          </ActionForm>
        </div>
      </details>
    </article>
  );
}
