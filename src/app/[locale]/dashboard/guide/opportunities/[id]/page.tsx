import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { getGuideBilling } from "@/lib/queries/billing";
import { getMatchingWeights } from "@/lib/settings";
import { availabilityRatio, scoreGuide, type GuideCandidate, type MatchCriteria } from "@/lib/domain/matching";
import { busyAssignmentRanges, busyRangesForGuide } from "@/lib/queries/availability";
import { daysUntil, formatDate, formatDateRange, inclusiveDays, todayUtc } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, Card, CardHeader, DefinitionList, Input, Textarea, Checkbox, Stars } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { applyToListingAction } from "@/lib/actions/guide";
import { GUIDE_TYPE_KEYS, statusLabel } from "@/lib/status";
import type { Dict } from "@/lib/i18n";

type T = (key: keyof Dict) => string;

export default async function GuideOpportunityDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const user = await requireGuide(locale);
  const today = todayUtc();

  const listing = await prisma.jobListing.findFirst({
    where: { id, deletedAt: null },
    include: {
      agency: {
        include: {
          city: true,
          country: true,
          _count: { select: { listings: true, members: true } },
        },
      },
      city: { include: { country: true } },
      languages: { include: { language: true } },
      expertise: { include: { category: true } },
    },
  });
  if (!listing) notFound();

  const [application, profile, billing, weights, agencyRating] = await Promise.all([
    prisma.application.findUnique({
      where: {
        listingId_guideProfileId: { listingId: listing.id, guideProfileId: user.guideProfileId },
      },
      include: { attachments: { include: { file: { select: { originalName: true, id: true } } } } },
    }),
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
    prisma.review.aggregate({
      where: { agencyId: listing.agencyId, status: "PUBLISHED" },
      _avg: { overall: true },
      _count: { _all: true },
    }),
  ]);

  if (listing.status !== "PUBLISHED" && !application) notFound();

  const destinationIds = profile.destinations.map((row) => row.cityId);
  const candidate: GuideCandidate = {
    id: profile.id,
    cityIds: destinationIds,
    cityNames: [],
    countryCode: null,
    languages: profile.languages.map((row) => ({ code: row.languageCode, proficiency: row.proficiency })),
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
  const criteria: MatchCriteria = {
    cityId: listing.cityId,
    languageCodes: listing.languages.map((row) => row.languageCode),
    expertiseIds: listing.expertise.map((row) => row.categoryId),
    budgetMaxCents: listing.dailyBudgetCents,
    startDate: listing.startDate,
    endDate: listing.endDate,
  };
  const match = scoreGuide(candidate, criteria, weights);
  const available = availabilityRatio(candidate, criteria) === 1;
  const days = inclusiveDays(listing.startDate, listing.endDate);
  const deadlinePassed = listing.applicationDeadline < today;
  const closed = listing.status !== "PUBLISHED" || deadlinePassed;
  const daysLeft = Math.max(0, daysUntil(listing.applicationDeadline, today));
  const agencyRatingValue =
    agencyRating._count._all > 0
      ? { average: Math.round((agencyRating._avg.overall ?? 0) * 10) / 10, count: agencyRating._count._all }
      : null;
  const applicationLimit = billing.entitlements?.applicationLimit ?? null;
  const canApply = applicationLimit === null || billing.usedThisMonth < applicationLimit;

  return (
    <>
      <PageHeader
        title={listing.title}
        description={`${listing.agency.name} · ${locale === "tr" ? listing.city.nameTr : listing.city.nameEn}, ${
          locale === "tr" ? listing.city.country.nameTr : listing.city.country.nameEn
        }`}
        eyebrow={t("guide.opportunities.title")}
      >
        <Badge tone={listing.agency.verificationStatus === "VERIFIED" ? "success" : "neutral"}>
          {listing.agency.verificationStatus === "VERIFIED"
            ? `✓ ${t("guide.opportunities.agencyVerified")}`
            : t("label.unverified")}
        </Badge>
        <Badge tone={match.score >= 70 ? "success" : "petrol"}>
          {t("guide.opportunities.match", { score: match.score })}
        </Badge>
      </PageHeader>

      <Link
        href={`/${locale}/dashboard/guide/opportunities`}
        className="mb-4 inline-block text-sm font-medium text-petrol-700 hover:underline"
      >
        ← {t("guide.opportunities.back")}
      </Link>

      {!application && closed ? (
        <div className="mb-4">
          <Alert tone="warning">{t("guide.opportunities.closed")}</Alert>
        </div>
      ) : null}
      {!application && !available ? (
        <div className="mb-4">
          <Alert tone="warning">{t("guide.opportunities.notAvailable")}</Alert>
        </div>
      ) : null}
      {!application && !canApply ? (
        <div className="mb-4">
          <Alert tone="warning">
            {t("guide.opportunities.limitReached")}{" "}
            <Link href={`/${locale}/dashboard/guide/subscription`} className="font-semibold underline">
              {t("guide.subscription.upgrade")}
            </Link>
          </Alert>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <Card>
            <CardHeader title={t("guide.opportunities.description")} />
            <div className="space-y-4 p-5">
              <DefinitionList
                items={[
                  {
                    label: t("guide.opportunities.dates"),
                    value: `${formatDateRange(listing.startDate, listing.endDate, locale)} · ${days} ${t("label.days")}`,
                  },
                  { label: t("guide.opportunities.group"), value: listing.groupSize },
                  {
                    label: t("guide.opportunities.budget"),
                    value: t("guide.opportunities.budgetPerDay", {
                      amount: formatMoney(listing.dailyBudgetCents, locale),
                    }),
                  },
                  {
                    label: t("guide.opportunities.deadline"),
                    value: `${formatDate(listing.applicationDeadline, locale)} · ${t("guide.opportunities.daysLeft", {
                      days: daysLeft,
                    })}`,
                  },
                  {
                    label: t("label.languages"),
                    value: listing.languages.map((row) => row.language.nameNative).join(", ") || "—",
                  },
                  {
                    label: t("guide.profile.guideType"),
                    value: listing.guideType
                      ? t(GUIDE_TYPE_KEYS[listing.guideType])
                      : t("home.search.anyType"),
                  },
                ]}
              />
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{listing.description}</p>
              {listing.requirements ? (
                <div>
                  <h3 className="text-sm font-semibold text-petrol-900">{t("guide.opportunities.requirements")}</h3>
                  <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                    {listing.requirements}
                  </p>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-1.5">
                {listing.expertise.map((row) => (
                  <Badge key={row.categoryId} tone="neutral">
                    {locale === "tr" ? row.category.nameTr : row.category.nameEn}
                  </Badge>
                ))}
              </div>
            </div>
          </Card>

          {application ? (
            <Card>
              <CardHeader
                title={t("guide.applications.details")}
                action={<Badge tone={statusLabel(t, application.status).tone}>{statusLabel(t, application.status).label}</Badge>}
              />
              <div className="space-y-3 p-5">
                <p className="text-sm text-muted">{t("guide.opportunities.alreadyApplied")}</p>
                <DefinitionList
                  items={[
                    {
                      label: t("guide.applications.rateLabel"),
                      value: formatMoney(application.requestedRateCents, locale),
                    },
                    {
                      label: t("guide.applications.submitted"),
                      value: formatDate(application.createdAt, locale),
                    },
                  ]}
                />
                {application.attachments.length > 0 ? (
                  <ul className="text-sm">
                    {application.attachments.map((attachment) => (
                      <li key={attachment.id}>
                        <a
                          href={`/api/files/${attachment.file.id}`}
                          className="text-petrol-700 underline underline-offset-2"
                          target="_blank"
                          rel="noreferrer"
                        >
                          {attachment.file.originalName}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <Link
                  href={`/${locale}/dashboard/guide/applications`}
                  className="inline-block text-sm font-semibold text-petrol-700 underline underline-offset-2"
                >
                  {t("guide.opportunities.viewApplication")}
                </Link>
              </div>
            </Card>
          ) : (
            <Card>
              <CardHeader title={t("guide.opportunities.applyTitle")} description={t("guide.opportunities.applyHelp")} />
              <div className="p-5">
                <ActionForm
                  action={applyToListingAction}
                  locale={locale}
                  hidden={{ listingId: listing.id }}
                  submitLabel={t("guide.opportunities.submit")}
                >
                  <Field
                    label={t("guide.opportunities.coverMessage")}
                    name="coverMessage"
                    required
                    hint={t("guide.opportunities.coverHelp")}
                  >
                    <Textarea id="coverMessage" name="coverMessage" rows={6} minLength={40} maxLength={3000} required />
                  </Field>
                  <Field
                    label={`${t("guide.opportunities.requestedRate")}`}
                    name="requestedRate"
                    required
                    hint={t("guide.profile.pricingHelp")}
                  >
                    <Input
                      id="requestedRate"
                      name="requestedRate"
                      inputMode="decimal"
                      defaultValue={
                        profile.dailyRateCents ? (profile.dailyRateCents / 100).toFixed(0) : ""
                      }
                      required
                    />
                  </Field>
                  <Field label={t("guide.opportunities.attachment")} name="attachment" hint={t("guide.opportunities.attachmentHelp")}>
                    <input
                      id="attachment"
                      name="attachment"
                      type="file"
                      accept="application/pdf"
                      className="block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-petrol-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-petrol-800"
                    />
                  </Field>
                  {billing.entitlements?.applicationLimit !== null ? (
                    <p className="text-xs text-muted">
                      {t("guide.opportunities.limitNote", {
                        limit: billing.entitlements?.applicationLimit ?? 0,
                        used: billing.usedThisMonth,
                      })}
                    </p>
                  ) : null}
                  <label htmlFor="confirmAvailability" className="flex items-start gap-2.5 text-sm text-slate-700">
                    <Checkbox id="confirmAvailability" name="confirmAvailability" required className="mt-0.5" />
                    {t("guide.opportunities.confirmAvailability")}
                  </label>
                </ActionForm>
              </div>
            </Card>
          )}
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader title={t("guide.opportunities.agency")} />
            <div className="space-y-2 p-5">
              <p className="text-sm font-semibold text-petrol-900">{listing.agency.name}</p>
              <p className="text-xs text-muted">
                {listing.agency.city ? `${listing.agency.city.nameEn}, ` : ""}
                {listing.agency.country.nameEn}
              </p>
              {agencyRatingValue ? (
                <Stars rating={agencyRatingValue.average} count={agencyRatingValue.count} />
              ) : (
                <p className="text-xs text-muted">{t("guide.reviews.empty")}</p>
              )}
              <Badge tone={listing.agency.verificationStatus === "VERIFIED" ? "success" : "neutral"}>
                {listing.agency.verificationStatus === "VERIFIED"
                  ? t("guide.opportunities.agencyVerified")
                  : t("label.unverified")}
              </Badge>
              {listing.agency.description ? (
                <p className="text-xs leading-relaxed text-muted">{listing.agency.description}</p>
              ) : null}
            </div>
          </Card>

          <Card>
            <CardHeader title={t("guide.opportunities.matchBreakdown")} />
            <div className="space-y-3 p-5">
              <p className="text-sm font-semibold text-petrol-900">
                {t("guide.opportunities.matchExplain", { score: match.score })}
              </p>
              <ul className="space-y-2">
                {match.breakdown.map((item) => (
                  <li key={item.criterion}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{t(`guide.match.${item.criterion}` as never)}</span>
                      <span className="text-muted">{Math.round(item.ratio * 100)}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-sand">
                      <div
                        className="h-full rounded-full bg-turquoise-500"
                        style={{ width: `${Math.round(item.ratio * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <p className={`text-xs font-medium ${available ? "text-emerald-700" : "text-amber-700"}`}>
                {available ? t("search.availableOn") : t("search.unavailableOn")}
              </p>
            </div>
          </Card>
        </aside>
      </div>
    </>
  );
}
