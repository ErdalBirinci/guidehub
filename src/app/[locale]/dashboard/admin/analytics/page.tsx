import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { PageHeader } from "@/components/layout/site-chrome";
import { Badge, ButtonLink, Card, CardHeader, EmptyState, StatCard, Table, Td, Th } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Platform analytics" };

export default async function AdminAnalyticsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const since = new Date(Date.now() - 30 * 86_400_000);

  const [
    usersByRole,
    totalUsers,
    subscriptionsByStatus,
    destinationCounts,
    languageCounts,
    listingVolume,
    assignmentVolume,
    applicationVolume,
    commissionAgg,
    paidCommissionAgg,
    applicationTotals,
    acceptedApplications,
  ] = await Promise.all([
    prisma.user.groupBy({ by: ["role"], _count: { _all: true }, where: { deletedAt: null } }),
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.subscription.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.guideDestination.groupBy({ by: ["cityId"], _count: { _all: true } }),
    prisma.jobLanguage.groupBy({ by: ["languageCode"], _count: { _all: true } }),
    prisma.jobListing.count({ where: { createdAt: { gte: since } } }),
    prisma.assignment.count({ where: { createdAt: { gte: since } } }),
    prisma.application.count({ where: { createdAt: { gte: since } } }),
    prisma.commissionLedgerEntry.aggregate({ _sum: { commissionCents: true }, _count: { _all: true } }),
    prisma.commissionLedgerEntry.aggregate({ where: { status: "PAID" }, _sum: { commissionCents: true } }),
    prisma.application.count(),
    prisma.application.count({ where: { status: { in: ["ACCEPTED", "SHORTLISTED"] } } }),
  ]);

  const guideDestinations = [...destinationCounts]
    .sort((a, b) => b._count._all - a._count._all)
    .slice(0, 8);
  const languageDemand = [...languageCounts]
    .sort((a, b) => b._count._all - a._count._all)
    .slice(0, 8);
  const cities = await prisma.city.findMany({
    where: { id: { in: guideDestinations.map((row) => row.cityId) } },
    select: { id: true, nameEn: true },
  });

  const cityName = new Map(cities.map((city) => [city.id, city.nameEn]));
  const languages = await prisma.language.findMany({
    where: { code: { in: languageDemand.map((row) => row.languageCode) } },
    select: { code: true, nameNative: true },
  });
  const languageName = new Map(languages.map((language) => [language.code, language.nameNative]));

  const totalSubscriptions = subscriptionsByStatus.reduce((sum, row) => sum + row._count._all, 0);
  const canceled = subscriptionsByStatus.find((row) => row.status === "CANCELED")?._count._all ?? 0;
  const churn = totalSubscriptions > 0 ? Math.round((canceled / totalSubscriptions) * 100) : 0;
  const conversion = applicationTotals > 0 ? Math.round((acceptedApplications / applicationTotals) * 100) : 0;
  const maxDestination = Math.max(1, ...guideDestinations.map((row) => row._count._all));

  return (
    <div>
      <PageHeader title={t("admin.analytics.title")} description={t("admin.analytics.subtitle")}>
        <ButtonLink href="/api/admin/export?type=applications" variant="outline" size="sm">
          {t("admin.analytics.export")}
        </ButtonLink>
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("admin.analytics.usersTotal")} value={totalUsers} />
        <StatCard label={t("admin.analytics.listingVolume")} value={listingVolume} hint={t("admin.analytics.period")} />
        <StatCard label={t("admin.analytics.assignmentVolume")} value={assignmentVolume} hint={t("admin.analytics.period")} />
        <StatCard label={t("admin.overview.applications")} value={applicationVolume} hint={t("admin.analytics.period")} />
        <StatCard
          label={t("admin.commissions.totalRecorded")}
          value={formatMoney(commissionAgg._sum.commissionCents ?? 0, locale)}
          hint={t("admin.analytics.revenueNote")}
        />
        <StatCard
          label={t("admin.commissions.totalPaid")}
          value={formatMoney(paidCommissionAgg._sum.commissionCents ?? 0, locale)}
        />
        <StatCard label={t("admin.analytics.conversion")} value={`${conversion}%`} />
        <StatCard label={t("admin.analytics.churn")} value={`${churn}%`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("admin.analytics.usersByRole")} />
          {usersByRole.length === 0 ? (
            <div className="p-5">
              <EmptyState title={t("admin.analytics.noData")} />
            </div>
          ) : (
            <Table caption={t("admin.analytics.usersByRole")}>
              <thead>
                <tr>
                  <Th>{t("admin.users.role")}</Th>
                  <Th>{t("admin.common.total")}</Th>
                </tr>
              </thead>
              <tbody>
                {usersByRole.map((row) => (
                  <tr key={row.role}>
                    <Td>{t(`label.${row.role.toLowerCase()}` as never)}</Td>
                    <Td>{row._count._all}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader title={t("admin.analytics.subscriptionBreakdown")} />
          <Table caption={t("admin.analytics.subscriptionBreakdown")}>
            <thead>
              <tr>
                <Th>{t("label.status")}</Th>
                <Th>{t("admin.common.total")}</Th>
              </tr>
            </thead>
            <tbody>
              {subscriptionsByStatus.map((row) => (
                <tr key={row.status}>
                  <Td>
                    <Badge tone={row.status === "ACTIVE" ? "success" : "neutral"}>{row.status}</Badge>
                  </Td>
                  <Td>{row._count._all}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>

        <Card>
          <CardHeader title={t("admin.analytics.topDestinations")} />
          {guideDestinations.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted">{t("admin.analytics.noData")}</p>
          ) : (
            <ul className="divide-y divide-line">
              {guideDestinations.map((row) => (
                <li key={row.cityId} className="px-5 py-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-petrol-900">{cityName.get(row.cityId) ?? row.cityId}</span>
                    <span className="text-muted">{row._count._all}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-sand-dark">
                    <div
                      className="h-1.5 rounded-full bg-petrol-600"
                      style={{ width: `${Math.round((row._count._all / maxDestination) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title={t("admin.analytics.topLanguages")} />
          {languageDemand.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted">{t("admin.analytics.noData")}</p>
          ) : (
            <Table caption={t("admin.analytics.topLanguages")}>
              <thead>
                <tr>
                  <Th>{t("label.language")}</Th>
                  <Th>{t("admin.common.total")}</Th>
                </tr>
              </thead>
              <tbody>
                {languageDemand.map((row) => (
                  <tr key={row.languageCode}>
                    <Td>{languageName.get(row.languageCode) ?? row.languageCode}</Td>
                    <Td>{row._count._all}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>

      <p className="mt-4 text-xs text-muted">{t("admin.analytics.revenueNote")}</p>
    </div>
  );
}
