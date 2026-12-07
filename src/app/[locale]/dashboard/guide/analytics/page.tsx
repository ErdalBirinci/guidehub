import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Card, CardHeader, EmptyState, StatCard } from "@/components/ui/primitives";

export default async function GuideAnalyticsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const user = await requireGuide(locale);

  const since = new Date(Date.now() - 30 * 86_400_000);

  const [profileViews, searchAppearances, invitations, applications, confirmed, offersReceived] = await Promise.all([
    prisma.analyticsEvent.count({
      where: { type: "guide.profile_view", guideProfileId: user.guideProfileId, createdAt: { gte: since } },
    }),
    prisma.analyticsEvent.count({
      where: { type: "guide.search_appearance", guideProfileId: user.guideProfileId, createdAt: { gte: since } },
    }),
    prisma.notification.count({
      where: { userId: user.id, type: "NEW_INVITATION", createdAt: { gte: since } },
    }),
    prisma.application.count({
      where: { guideProfileId: user.guideProfileId, createdAt: { gte: since } },
    }),
    prisma.assignment.count({
      where: {
        guideProfileId: user.guideProfileId,
        status: { in: ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] },
        createdAt: { gte: since },
      },
    }),
    prisma.offer.count({
      where: { guideProfileId: user.guideProfileId, createdAt: { gte: since } },
    }),
  ]);

  const successRate =
    applications > 0 ? Math.round((Math.min(applications, confirmed) / applications) * 100) : 0;

  const hasActivity = profileViews + searchAppearances + invitations + applications + offersReceived > 0;

  return (
    <>
      <PageHeader title={t("guide.analytics.title")} description={t("guide.analytics.subtitle")}>
        <span className="text-xs text-muted">{t("guide.analytics.period")}</span>
      </PageHeader>

      {!hasActivity ? (
        <EmptyState
          title={t("guide.overview.noActivity")}
          description={t("guide.analytics.empty")}
          action={
            <Link href={`/${locale}/dashboard/guide/profile`} className="text-sm font-semibold text-petrol-700 underline">
              {t("guide.overview.completeProfile")}
            </Link>
          }
        />
      ) : null}

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("guide.analytics.views")} value={profileViews} hint={t("guide.analytics.viewsHelp")} />
        <StatCard
          label={t("guide.analytics.appearances")}
          value={searchAppearances}
          hint={t("guide.analytics.appearancesHelp")}
        />
        <StatCard label={t("guide.analytics.invitations")} value={invitations} hint={t("guide.analytics.invitationsHelp")} />
        <StatCard label={t("guide.analytics.applications")} value={applications} hint={t("guide.overview.helpApplications")} />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label={t("guide.analytics.successRate")}
          value={`${successRate}%`}
          hint={t("guide.analytics.conversionHelp")}
        />
        <StatCard
          label={t("guide.analytics.conversion")}
          value={`${offersReceived} ${t("guide.nav.offers").toLowerCase()}`}
          hint={t("guide.offers.subtitle")}
        />
        <StatCard label={t("guide.analytics.commission")} value="0%" hint={t("guide.profile.ratesNote")} />
      </div>

      <Card className="mt-6">
        <CardHeader title={t("guide.analytics.privacyNote")} />
        <div className="p-5">
          <Alert tone="info">{t("guide.analytics.privacyNote")}</Alert>
          <p className="mt-3 text-xs text-muted">{t("guide.analytics.viewsHelp")}</p>
          <p className="mt-1 text-xs text-muted">{t("guide.analytics.appearancesHelp")}</p>
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            <Link href={`/${locale}/dashboard/guide/reviews`} className="font-semibold text-petrol-700 underline">
              {t("guide.reviews.title")}
            </Link>
            <Link href={`/${locale}/dashboard/guide/opportunities`} className="font-semibold text-petrol-700 underline">
              {t("guide.opportunities.title")}
            </Link>
          </div>
        </div>
      </Card>
    </>
  );
}
