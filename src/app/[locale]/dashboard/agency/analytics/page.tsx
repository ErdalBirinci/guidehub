import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { addDays, todayUtc } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Card, CardHeader, StatCard } from "@/components/ui/primitives";

export default async function AgencyAnalyticsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const ctx = await requireAgency(locale);

  const since = addDays(todayUtc(), -30);

  const members = await prisma.agencyMember.findMany({
    where: { agencyId: ctx.agencyId },
    select: { userId: true },
  });
  const memberIds = members.map((member) => member.userId);

  const [searches, profileViews, invitations, applications, confirmed, assignments, accepted] =
    await Promise.all([
      prisma.analyticsEvent.count({
        where: { type: "agency.guide_search", userId: { in: memberIds }, createdAt: { gte: since } },
      }),
      prisma.analyticsEvent.count({
        where: { type: "guide.profile_view", userId: { in: memberIds }, createdAt: { gte: since } },
      }),
      prisma.auditLog.count({
        where: { action: "invitation.sent", actorId: { in: memberIds }, createdAt: { gte: since } },
      }),
      prisma.application.count({
        where: { listing: { agencyId: ctx.agencyId }, createdAt: { gte: since } },
      }),
      prisma.assignment.count({
        where: {
          agencyId: ctx.agencyId,
          status: { in: ["CONFIRMED", "IN_PROGRESS", "COMPLETED"] },
          createdAt: { gte: since },
        },
      }),
      prisma.assignment.aggregate({
        where: { agencyId: ctx.agencyId, createdAt: { gte: since } },
        _avg: { dailyRateCents: true },
      }),
      prisma.application.aggregate({
        where: { listing: { agencyId: ctx.agencyId }, status: "ACCEPTED", createdAt: { gte: since } },
        _avg: { requestedRateCents: true },
      }),
    ]);

  const averageRate =
    assignments._avg.dailyRateCents ?? accepted._avg.requestedRateCents ?? null;
  const conversion = applications > 0 ? Math.round((confirmed / applications) * 100) : 0;
  const noActivity =
    searches === 0 && profileViews === 0 && invitations === 0 && applications === 0 && confirmed === 0;

  return (
    <div className="space-y-6">
      <PageHeader title={t("agency.analytics.title")} description={t("agency.analytics.subtitle")} />

      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        {t("agency.analytics.period")}
      </p>

      {noActivity ? <Alert tone="info">{t("agency.analytics.noActivity")}</Alert> : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard label={t("agency.analytics.searches")} value={searches} />
        <StatCard label={t("agency.analytics.profilesViewed")} value={profileViews} />
        <StatCard label={t("agency.analytics.invitations")} value={invitations} />
        <StatCard label={t("agency.analytics.applications")} value={applications} />
        <StatCard label={t("agency.analytics.confirmed")} value={confirmed} />
        <StatCard
          label={t("agency.analytics.avgRate")}
          value={averageRate !== null ? formatMoney(Math.round(averageRate), locale) : "—"}
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("agency.analytics.conversion")} description={t("agency.analytics.conversionHelp")} />
          <div className="px-5 py-5">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-semibold text-petrol-900">{conversion}%</span>
              <span className="text-xs text-muted">
                {confirmed} / {applications}
              </span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-sand-dark">
              <div
                className="h-2 rounded-full bg-turquoise-500"
                style={{ width: `${Math.min(100, conversion)}%` }}
                role="img"
                aria-label={`${conversion}%`}
              />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("agency.analytics.privacyNote")} />
          <div className="px-5 py-4 text-sm leading-relaxed text-muted">
            <p>
              {t("agency.analytics.searches")}: {searches} · {t("agency.analytics.profilesViewed")}:{" "}
              {profileViews}
            </p>
            <p className="mt-2 text-xs">{t("agency.analytics.privacyNote")}</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
