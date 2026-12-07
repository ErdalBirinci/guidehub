import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { getGuideBilling } from "@/lib/queries/billing";
import { formatMoney } from "@/lib/money";
import { formatDateRange, todayUtc } from "@/lib/dates";
import { statusLabel } from "@/lib/status";
import { PageHeader } from "@/components/layout/site-chrome";
import { Badge, ButtonLink, Card, CardHeader, EmptyState, StatCard } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function GuideOverviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const user = await requireGuide(locale);

  const today = todayUtc();
  const since = new Date(Date.now() - 30 * 86_400_000);

  const profile = await prisma.guideProfile.findUniqueOrThrow({
    where: { id: user.guideProfileId },
    include: {
      baseCity: true,
      languages: true,
      expertise: true,
      destinations: true,
      documents: { select: { status: true } },
      availability: { select: { id: true }, take: 1 },
      availabilityRules: { select: { id: true }, take: 1 },
    },
  });

  const [
    billing,
    applications,
    pendingOffers,
    confirmedCount,
    upcoming,
    unreadMessages,
    ratingAgg,
    profileViews,
    invitations,
    matchingListings,
    appliedListingIds,
  ] = await Promise.all([
    getGuideBilling(user.id, user.guideProfileId),
    prisma.application.count({ where: { guideProfileId: user.guideProfileId } }),
    prisma.offer.count({
      where: { guideProfileId: user.guideProfileId, status: { in: ["SENT", "VIEWED"] } },
    }),
    prisma.assignment.count({
      where: { guideProfileId: user.guideProfileId, status: { in: ["CONFIRMED", "IN_PROGRESS"] } },
    }),
    prisma.assignment.findFirst({
      where: {
        guideProfileId: user.guideProfileId,
        status: { in: ["CONFIRMED", "IN_PROGRESS"] },
        endDate: { gte: today },
      },
      include: { agency: { select: { name: true } }, offer: { include: { destinationCity: true } } },
      orderBy: { startDate: "asc" },
    }),
    prisma.message.count({
      where: {
        readAt: null,
        hiddenByAdmin: false,
        senderId: { not: user.id },
        conversation: { guideProfileId: user.guideProfileId },
      },
    }),
    prisma.review.aggregate({
      where: { guideProfileId: user.guideProfileId, status: "PUBLISHED" },
      _avg: { overall: true },
      _count: { _all: true },
    }),
    prisma.analyticsEvent.count({
      where: {
        type: "guide.profile_view",
        guideProfileId: user.guideProfileId,
        createdAt: { gte: since },
      },
    }),
    prisma.notification.count({
      where: { userId: user.id, type: "NEW_INVITATION", createdAt: { gte: since } },
    }),
    prisma.jobListing.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        applicationDeadline: { gte: today },
        cityId: { in: profile.destinations.map((d) => d.cityId) },
      },
      select: { id: true },
    }),
    prisma.application.findMany({
      where: { guideProfileId: user.guideProfileId },
      select: { listingId: true },
    }),
  ]);

  const applied = new Set(appliedListingIds.map((row) => row.listingId));
  const opportunityCount =
    profile.destinations.length > 0
      ? matchingListings.filter((listing) => !applied.has(listing.id)).length
      : 0;
  const appliedCount = applied.size;

  /* Profile completion is a weighted checklist of the fields search depends on. */
  const checklist: { key: string; label: string; done: boolean; weight: number; href: string }[] = [
    { key: "identity", label: t("guide.profile.identity"), done: Boolean(profile.headline), weight: 1, href: `/${locale}/dashboard/guide/profile?step=personal` },
    { key: "classification", label: t("guide.profile.step.classification"), done: Boolean(profile.baseCityId && profile.guideType), weight: 1, href: `/${locale}/dashboard/guide/profile?step=classification` },
    { key: "languages", label: t("guide.profile.step.languages"), done: profile.languages.length > 0, weight: 2, href: `/${locale}/dashboard/guide/profile?step=languages` },
    { key: "expertise", label: t("guide.profile.step.expertise"), done: profile.expertise.length > 0, weight: 2, href: `/${locale}/dashboard/guide/profile?step=expertise` },
    { key: "bio", label: t("label.bio"), done: Boolean(profile.bio && profile.bio.length >= 60), weight: 2, href: `/${locale}/dashboard/guide/profile?step=experience` },
    { key: "rate", label: t("guide.profile.step.pricing"), done: Boolean(profile.dailyRateCents), weight: 2, href: `/${locale}/dashboard/guide/profile?step=pricing` },
    { key: "photo", label: t("guide.profile.photoOptional"), done: Boolean(profile.photoFileId), weight: 1, href: `/${locale}/dashboard/guide/profile?step=personal` },
    {
      key: "availability",
      label: t("guide.profile.step.availability"),
      done: profile.availability.length > 0 || profile.availabilityRules.length > 0,
      weight: 1,
      href: `/${locale}/dashboard/guide/availability`,
    },
    { key: "documents", label: t("guide.profile.step.verification"), done: profile.documents.length > 0, weight: 2, href: `/${locale}/dashboard/guide/verification` },
  ];
  const totalWeight = checklist.reduce((sum, item) => sum + item.weight, 0);
  const doneWeight = checklist.filter((item) => item.done).reduce((sum, item) => sum + item.weight, 0);
  const completion = Math.round((doneWeight / totalWeight) * 100);
  const missing = checklist.filter((item) => !item.done);
  const verification = statusLabel(t, profile.verificationStatus);
  const rating = ratingAgg._count._all > 0 ? Math.round((ratingAgg._avg.overall ?? 0) * 10) / 10 : null;
  const planName = billing.entitlements
    ? locale === "tr"
      ? billing.entitlements.planNameTr
      : billing.entitlements.planNameEn
    : t("guide.overview.freePlan");

  return (
    <>
      <PageHeader
        eyebrow={t("guide.workspace")}
        title={t("guide.overview.welcome", { name: user.firstName })}
        description={t("guide.overview.subtitle")}
      >
        <ButtonLink href={`/${locale}/dashboard/guide/profile`} variant="secondary">
          {t("guide.overview.completeProfile")}
        </ButtonLink>
        {profile.isPublic ? (
          <ButtonLink href={`/${locale}/guides/${profile.id}`} variant="outline">
            {t("guide.profile.preview")}
          </ButtonLink>
        ) : null}
      </PageHeader>

      {profile.demoData ? (
        <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          {t("guide.overview.demoNotice")}
        </div>
      ) : null}

      {!profile.isPublic ? (
        <div className="mb-5 rounded-lg border border-line bg-white px-4 py-3 text-sm text-slate-700">
          <p className="font-medium text-petrol-900">{t("guide.overview.profileHidden")}</p>
          <p className="mt-0.5 text-muted">{t("guide.overview.completionTip")}</p>
          <Link
            href={`/${locale}/dashboard/guide/profile?step=review`}
            className="mt-2 inline-block text-sm font-semibold text-petrol-700 underline underline-offset-2"
          >
            {t("guide.overview.publishNow")}
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-line bg-white p-4 sm:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              {t("guide.overview.profileCompletion")}
            </p>
            <span className="text-sm font-semibold text-petrol-900">{completion}%</span>
          </div>
          <div
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sand"
            role="progressbar"
            aria-valuenow={completion}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t("guide.overview.profileCompletion")}
          >
            <div className="h-full rounded-full bg-turquoise-500" style={{ width: `${completion}%` }} />
          </div>
          {missing.length > 0 ? (
            <div className="mt-3">
              <p className="text-xs font-medium text-muted">{t("guide.profile.missing")}</p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {missing.slice(0, 4).map((item) => (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      className="inline-block rounded border border-line bg-sand px-2 py-1 text-xs text-slate-700 hover:border-petrol-300"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-2 text-xs text-emerald-700">{t("guide.overview.completionTip")}</p>
          )}
        </div>

        <StatCard
          label={t("guide.overview.verificationStatus")}
          value={verification.label}
          hint={`${profile.documents.length} ${t("guide.verification.documents").toLowerCase()}`}
          href={`/${locale}/dashboard/guide/verification`}
        />
        <StatCard
          label={t("guide.overview.subscription")}
          value={planName}
          hint={
            billing.entitlements?.applicationLimit === null
              ? t("guide.subscription.unlimitedApplications")
              : t("guide.opportunities.limitNote", {
                  limit: billing.entitlements?.applicationLimit ?? 0,
                  used: billing.usedThisMonth,
                })
          }
          href={`/${locale}/dashboard/guide/subscription`}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("guide.overview.newOpportunities")}
          value={opportunityCount}
          hint={t("guide.overview.helpOpportunities")}
          href={`/${locale}/dashboard/guide/opportunities`}
        />
        <StatCard
          label={t("guide.overview.invitations")}
          value={invitations}
          hint={t("guide.overview.invitationsHelp")}
        />
        <StatCard
          label={t("guide.overview.applications")}
          value={applications}
          hint={t("guide.overview.helpApplications")}
          href={`/${locale}/dashboard/guide/applications`}
        />
        <StatCard
          label={t("guide.overview.pendingOffers")}
          value={pendingOffers}
          hint={t("guide.overview.helpOffers")}
          href={`/${locale}/dashboard/guide/offers`}
          tone={pendingOffers > 0 ? "orange" : "default"}
        />
        <StatCard
          label={t("guide.overview.confirmed")}
          value={confirmedCount}
          hint={t("guide.overview.helpOffers")}
          href={`/${locale}/dashboard/guide/assignments`}
        />
        <StatCard
          label={t("guide.overview.messages")}
          value={unreadMessages}
          hint={t("guide.overview.helpMessages")}
          href={`/${locale}/dashboard/guide/messages`}
        />
        <StatCard
          label={t("guide.overview.rating")}
          value={rating === null ? "—" : rating.toFixed(1)}
          hint={`${ratingAgg._count._all} ${t("label.reviews").toLowerCase()}`}
          href={`/${locale}/dashboard/guide/reviews`}
        />
        <StatCard
          label={t("guide.overview.profileViews")}
          value={profileViews}
          hint={t("guide.overview.helpViews")}
          href={`/${locale}/dashboard/guide/analytics`}
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title={t("guide.overview.upcoming")}
            action={
              <Link
                href={`/${locale}/dashboard/guide/assignments`}
                className="text-xs font-semibold text-petrol-700 hover:underline"
              >
                {t("guide.overview.viewAll")}
              </Link>
            }
          />
          <div className="p-5">
            {upcoming ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="success">{statusLabel(t, upcoming.status).label}</Badge>
                  <span className="text-sm font-semibold text-petrol-900">{upcoming.agency.name}</span>
                </div>
                <p className="text-sm text-slate-700">
                  {formatDateRange(upcoming.startDate, upcoming.endDate, locale)}
                </p>
                <p className="text-sm text-muted">{upcoming.offer.destinationCity.nameEn}</p>
                <p className="text-sm font-medium text-petrol-900">
                  {formatMoney(upcoming.totalAmountCents, locale)}{" "}
                  <span className="text-xs font-normal text-muted">({formatMoney(upcoming.dailyRateCents, locale)} / {t("label.day")})</span>
                </p>
                <p className="text-xs text-muted">{t("guide.offers.paymentNote")}</p>
                <Link
                  href={`/${locale}/dashboard/guide/assignments`}
                  className="inline-block text-sm font-semibold text-petrol-700 underline underline-offset-2"
                >
                  {t("guide.assignments.terms")}
                </Link>
              </div>
            ) : (
              <EmptyState title={t("guide.overview.noUpcoming")} />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title={t("guide.overview.nextSteps")} />
          <div className="divide-y divide-line">
            {[
              {
                done: Boolean(profile.headline && profile.bio),
                label: t("guide.profile.subtitle"),
                href: `/${locale}/dashboard/guide/profile`,
              },
              {
                done: profile.verificationStatus === "APPROVED",
                label: t("guide.verification.title"),
                href: `/${locale}/dashboard/guide/verification`,
              },
              {
                done: profile.destinations.length > 0,
                label: t("guide.profile.destinations"),
                href: `/${locale}/dashboard/guide/profile?step=experience`,
              },
              {
                done: billing.plan?.code !== "guide_starter",
                label: t("guide.subscription.title"),
                href: `/${locale}/dashboard/guide/subscription`,
              },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-sand/60"
              >
                <span className={item.done ? "text-muted line-through" : "font-medium text-slate-700"}>
                  {item.label}
                </span>
                <span aria-hidden="true" className={item.done ? "text-emerald-600" : "text-slate-400"}>
                  {item.done ? "✓" : "→"}
                </span>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      {appliedCount > 0 ? (
        <p className="mt-4 text-xs text-muted">
          {t("guide.applications.count", { count: appliedCount })} · {t("guide.overview.helpApplications")}
        </p>
      ) : null}
    </>
  );
}
