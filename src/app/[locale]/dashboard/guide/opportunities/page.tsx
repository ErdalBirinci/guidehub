import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { getGuideBilling } from "@/lib/queries/billing";
import { getMatchingWeights } from "@/lib/settings";
import { availabilityRatio, scoreGuide, type GuideCandidate, type MatchCriteria } from "@/lib/domain/matching";
import { busyAssignmentRanges, busyRangesForGuide } from "@/lib/queries/availability";
import { daysUntil, formatDateRange, inclusiveDays, todayUtc } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, ButtonLink, EmptyState, Stars } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function GuideOpportunitiesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const user = await requireGuide(locale);
  const today = todayUtc();

  const [profile, billing, weights] = await Promise.all([
    prisma.guideProfile.findUniqueOrThrow({
      where: { id: user.guideProfileId },
      include: {
        destinations: { select: { cityId: true } },
        languages: { select: { languageCode: true, proficiency: true } },
        expertise: { select: { categoryId: true } },
        availability: { where: { endDate: { gte: today } }, select: { startDate: true, endDate: true, type: true } },
        assignments: busyAssignmentRanges,
      },
    }),
    getGuideBilling(user.id, user.guideProfileId),
    getMatchingWeights(),
  ]);

  const destinationIds = profile.destinations.map((row) => row.cityId);

  const [listings, applications, agencyRatings] = await Promise.all([
    prisma.jobListing.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        applicationDeadline: { gte: today },
        ...(destinationIds.length > 0 ? { cityId: { in: destinationIds } } : {}),
      },
      include: {
        agency: { select: { id: true, name: true, verificationStatus: true } },
        city: true,
        languages: { include: { language: true } },
        expertise: { include: { category: true } },
      },
      orderBy: { startDate: "asc" },
      take: 60,
    }),
    prisma.application.findMany({
      where: { guideProfileId: user.guideProfileId },
      select: { listingId: true },
    }),
    prisma.review.groupBy({
      by: ["agencyId"],
      where: { status: "PUBLISHED" },
      _avg: { overall: true },
      _count: { _all: true },
    }),
  ]);

  const applied = new Set(applications.map((row) => row.listingId));
  const ratingByAgency = new Map(
    agencyRatings
      .filter((row) => row.agencyId)
      .map((row) => [
        row.agencyId as string,
        { average: row._avg.overall ? Math.round(row._avg.overall * 10) / 10 : null, count: row._count._all },
      ]),
  );

  const candidate: GuideCandidate = {
    id: profile.id,
    cityIds: destinationIds,
    cityNames: [],
    countryCode: null,
    languages: profile.languages.map((row) => ({
      code: row.languageCode,
      proficiency: row.proficiency,
    })),
    expertiseIds: profile.expertise.map((row) => row.categoryId),
    unavailableRanges: busyRangesForGuide(profile),
    dailyRateCents: profile.dailyRateCents,
    verificationStatus: profile.verificationStatus,
    badges: profile.badges,
    yearsExperience: profile.yearsExperience,
    ratingAverage: null,
    reviewCount: 0,
    featured: false,
  };

  const scored = listings
    .filter((listing) => !applied.has(listing.id))
    .map((listing) => {
      const criteria: MatchCriteria = {
        cityId: listing.cityId,
        languageCodes: listing.languages.map((row) => row.languageCode),
        expertiseIds: listing.expertise.map((row) => row.categoryId),
        budgetMaxCents: listing.dailyBudgetCents,
        startDate: listing.startDate,
        endDate: listing.endDate,
      };
      const result = scoreGuide(candidate, criteria, weights);
      const available = availabilityRatio(candidate, criteria) === 1;
      return { listing, result, available };
    })
    .sort((a, b) => b.result.score - a.result.score);

  const applicationLimit = billing.entitlements?.applicationLimit ?? null;
  const remaining =
    applicationLimit === null ? null : Math.max(0, applicationLimit - billing.usedThisMonth);
  const canApply = applicationLimit === null || billing.usedThisMonth < applicationLimit;

  const remainingText =
    remaining === null
      ? t("guide.subscription.unlimitedApplications")
      : t("guide.opportunities.limitNote", {
          limit: applicationLimit ?? 0,
          used: billing.usedThisMonth,
        });

  return (
    <>
      <PageHeader title={t("guide.opportunities.title")} description={t("guide.opportunities.subtitle")}>
        <Badge tone={canApply ? "neutral" : "danger"}>{remainingText}</Badge>
      </PageHeader>

      {!canApply ? (
        <div className="mb-4">
          <Alert tone="warning" title={t("guide.opportunities.limitReached")}>
            <Link href={`/${locale}/dashboard/guide/subscription`} className="font-semibold underline">
              {t("guide.subscription.upgrade")}
            </Link>
          </Alert>
        </div>
      ) : null}

      {destinationIds.length === 0 || profile.languages.length === 0 ? (
        <div className="mb-4">
          <Alert tone="info">
            {t("guide.opportunities.noProfile")}{" "}
            <Link href={`/${locale}/dashboard/guide/profile`} className="font-semibold underline">
              {t("guide.overview.completeProfile")}
            </Link>
          </Alert>
        </div>
      ) : null}

      {scored.length === 0 ? (
        <EmptyState
          title={t("guide.opportunities.empty")}
          description={t("guide.opportunities.emptyHelp")}
          action={
            <ButtonLink href={`/${locale}/guides`} variant="outline">
              {t("nav.findGuides")}
            </ButtonLink>
          }
        />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {scored.map(({ listing, result, available }) => {
            const days = inclusiveDays(listing.startDate, listing.endDate);
            const left = Math.max(0, daysUntil(listing.applicationDeadline, today));
            const agencyRating = ratingByAgency.get(listing.agency.id);
            return (
              <li key={listing.id}>
                <article className="flex h-full flex-col rounded-xl border border-line bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={result.score >= 70 ? "success" : result.score >= 45 ? "petrol" : "neutral"}>
                          {t("guide.opportunities.match", { score: result.score })}
                        </Badge>
                        {listing.agency.verificationStatus === "VERIFIED" ? (
                          <Badge tone="success">✓ {t("guide.opportunities.agencyVerified")}</Badge>
                        ) : null}
                      </div>
                      <h2 className="mt-2 text-base font-semibold text-petrol-900">
                        <Link href={`/${locale}/dashboard/guide/opportunities/${listing.id}`} className="hover:underline">
                          {listing.title}
                        </Link>
                      </h2>
                      <p className="mt-1 text-xs text-muted">
                        {listing.agency.name} · {locale === "tr" ? listing.city.nameTr : listing.city.nameEn}
                      </p>
                      {agencyRating && agencyRating.count > 0 ? (
                        <div className="mt-1.5">
                          <Stars rating={agencyRating.average} count={agencyRating.count} />
                        </div>
                      ) : null}
                    </div>
                    <p className="whitespace-nowrap text-sm font-semibold text-petrol-900">
                      {formatMoney(listing.dailyBudgetCents, locale)}
                      <span className="block text-right text-[0.6875rem] font-normal text-muted">/ {t("label.day")}</span>
                    </p>
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                    <div>
                      <dt className="text-muted">{t("guide.opportunities.dates")}</dt>
                      <dd className="font-medium text-slate-800">
                        {formatDateRange(listing.startDate, listing.endDate, locale)} · {days} {t("label.days")}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{t("guide.opportunities.group")}</dt>
                      <dd className="font-medium text-slate-800">{listing.groupSize}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{t("guide.opportunities.deadline")}</dt>
                      <dd className="font-medium text-slate-800">{left} {t("label.days")}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{t("label.languages")}</dt>
                      <dd className="font-medium text-slate-800">
                        {listing.languages.map((row) => row.language.nameNative).join(", ") || "—"}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3 flex flex-wrap gap-1">
                    {listing.expertise.map((row) => (
                      <Badge key={row.categoryId} tone="neutral">
                        {locale === "tr" ? row.category.nameTr : row.category.nameEn}
                      </Badge>
                    ))}
                  </div>

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                    <span className={`text-xs font-medium ${available ? "text-emerald-700" : "text-amber-700"}`}>
                      {available ? t("search.availableOn") : t("search.unavailableOn")}
                    </span>
                    <ButtonLink href={`/${locale}/dashboard/guide/opportunities/${listing.id}`} size="sm">
                      {t("guide.opportunities.viewDetails")}
                    </ButtonLink>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
