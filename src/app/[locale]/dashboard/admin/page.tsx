import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, Card, CardHeader, StatCard, Table, Td, Th, EmptyState } from "@/components/ui/primitives";
import { StateBadge } from "./_components";

export const metadata: Metadata = { title: "Platform overview" };

export default async function AdminOverviewPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000);

  const [
    guides,
    agencies,
    pendingVerification,
    verifiedGuides,
    activeListings,
    applications,
    activeAssignments,
    activeSubscriptions,
    subscriptionPayments,
    commissionAgg,
    newRegistrations,
    openReports,
    pendingAgencies,
    openTickets,
    recentUsers,
    recentAudit,
    pendingDocs,
  ] = await Promise.all([
    prisma.guideProfile.count({ where: { user: { deletedAt: null } } }),
    prisma.agency.count({ where: { deletedAt: null } }),
    prisma.guideDocument.count({ where: { status: { in: ["PENDING", "ADDITIONAL_INFO_REQUIRED"] } } }),
    prisma.guideProfile.count({ where: { verificationStatus: "APPROVED" } }),
    prisma.jobListing.count({ where: { status: "PUBLISHED", deletedAt: null } }),
    prisma.application.count(),
    prisma.assignment.count({ where: { status: { in: ["CONFIRMED", "IN_PROGRESS"] } } }),
    prisma.subscription.count({ where: { status: { in: ["ACTIVE", "TRIALING"] } } }),
    prisma.payment.aggregate({
      where: { type: "SUBSCRIPTION", status: "SUCCEEDED" },
      _sum: { amountCents: true },
    }),
    prisma.commissionLedgerEntry.aggregate({ _sum: { commissionCents: true } }),
    prisma.user.count({ where: { createdAt: { gte: thirtyDaysAgo }, deletedAt: null } }),
    prisma.report.count({ where: { status: { in: ["OPEN", "REVIEWING"] } } }),
    prisma.agency.count({ where: { verificationStatus: "PENDING" } }),
    prisma.supportTicket.count({ where: { status: { in: ["OPEN", "PENDING"] } } }),
    prisma.user.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { actor: { select: { firstName: true, lastName: true, email: true } } },
    }),
    prisma.guideDocument.findMany({
      where: { status: { in: ["PENDING", "ADDITIONAL_INFO_REQUIRED"] } },
      orderBy: { createdAt: "asc" },
      take: 5,
      include: { guideProfile: { select: { id: true, displayName: true } } },
    }),
  ]);

  const queues = [
    { href: `/${locale}/dashboard/admin/verification`, label: t("admin.nav.guideVerification"), count: pendingVerification },
    { href: `/${locale}/dashboard/admin/agencies`, label: t("admin.nav.agencyVerification"), count: pendingAgencies },
    { href: `/${locale}/dashboard/admin/reports`, label: t("admin.nav.reports"), count: openReports },
    { href: `/${locale}/dashboard/admin/support`, label: t("admin.nav.support"), count: openTickets },
  ];

  return (
    <div>
      <PageHeader title={t("admin.overview.title")} description={t("admin.overview.subtitle")} />

      <Alert tone="info">{t("admin.overview.demoNotice")}</Alert>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("admin.overview.totalGuides")}
          value={guides}
          href={`/${locale}/dashboard/admin/users?role=GUIDE`}
        />
        <StatCard
          label={t("admin.overview.totalAgencies")}
          value={agencies}
          href={`/${locale}/dashboard/admin/agencies`}
        />
        <StatCard
          label={t("admin.overview.verifiedGuides")}
          value={verifiedGuides}
          href={`/${locale}/dashboard/admin/users?role=GUIDE&verified=1`}
        />
        <StatCard
          label={t("admin.overview.pendingVerifications")}
          value={pendingVerification}
          tone={pendingVerification > 0 ? "orange" : "default"}
          href={`/${locale}/dashboard/admin/verification`}
        />
        <StatCard label={t("admin.overview.activeListings")} value={activeListings} href={`/${locale}/dashboard/admin/listings`} />
        <StatCard label={t("admin.overview.applications")} value={applications} href={`/${locale}/dashboard/admin/applications`} />
        <StatCard label={t("admin.overview.activeAssignments")} value={activeAssignments} href={`/${locale}/dashboard/admin/assignments`} />
        <StatCard label={t("admin.overview.activeSubscriptions")} value={activeSubscriptions} href={`/${locale}/dashboard/admin/subscriptions`} />
        <StatCard
          label={t("admin.overview.subscriptionRevenue")}
          value={formatMoney(subscriptionPayments._sum.amountCents ?? 0, locale)}
          hint={t("admin.subscriptions.mrrNote")}
          href={`/${locale}/dashboard/admin/payments`}
        />
        <StatCard
          label={t("admin.overview.commissionTotals")}
          value={formatMoney(commissionAgg._sum.commissionCents ?? 0, locale)}
          hint={t("admin.commissions.outstandingNote")}
          href={`/${locale}/dashboard/admin/commissions`}
        />
        <StatCard label={t("admin.overview.newRegistrations")} value={newRegistrations} href={`/${locale}/dashboard/admin/users?since=30`} />
        <StatCard
          label={t("admin.overview.openReports")}
          value={openReports}
          tone={openReports > 0 ? "orange" : "default"}
          href={`/${locale}/dashboard/admin/reports`}
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("admin.overview.queues")} level={2} />
          <ul className="divide-y divide-line">
            {queues.map((queue) => (
              <li key={queue.href} className="flex items-center justify-between px-5 py-3">
                <Link href={queue.href} className="text-sm font-medium text-petrol-800 hover:underline">
                  {queue.label}
                </Link>
                {queue.count > 0 ? <Badge tone="warning">{queue.count}</Badge> : <Badge tone="success">0</Badge>}
              </li>
            ))}
          </ul>
          <div className="border-t border-line p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              {t("admin.overview.quickLinks")}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {[
                { href: `/${locale}/dashboard/admin/commissions`, label: t("admin.nav.commissions") },
                { href: `/${locale}/dashboard/admin/settings`, label: t("admin.nav.settings") },
                { href: `/${locale}/dashboard/admin/audit`, label: t("admin.nav.audit") },
                { href: `/${locale}/dashboard/admin/analytics`, label: t("admin.nav.analytics") },
              ].map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-petrol-800 hover:bg-petrol-50"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("admin.overview.recentSignups")} level={2} />
          {recentUsers.length === 0 ? (
            <div className="p-5">
              <EmptyState title={t("admin.common.noResults")} />
            </div>
          ) : (
            <Table caption={t("admin.overview.recentSignups")}>
              <thead>
                <tr>
                  <Th>{t("label.fullName")}</Th>
                  <Th>{t("admin.users.role")}</Th>
                  <Th>{t("label.status")}</Th>
                  <Th>{t("admin.users.registered")}</Th>
                </tr>
              </thead>
              <tbody>
                {recentUsers.map((user) => (
                  <tr key={user.id}>
                    <Td>
                      <Link
                        href={`/${locale}/dashboard/admin/users/${user.id}`}
                        className="font-medium text-petrol-800 hover:underline"
                      >
                        {user.firstName} {user.lastName}
                      </Link>
                      <span className="block text-xs text-muted">{user.email}</span>
                    </Td>
                    <Td>{t(`label.${user.role.toLowerCase()}` as never)}</Td>
                    <Td>
                      <StateBadge t={t} status={user.status} />
                    </Td>
                    <Td>{formatDate(user.createdAt, locale)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title={t("admin.overview.pendingVerifications")}
            action={
              <Link
                href={`/${locale}/dashboard/admin/verification`}
                className="text-xs font-semibold text-petrol-700 hover:underline"
              >
                {t("action.viewAll")}
              </Link>
            }
          />
          {pendingDocs.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted">{t("admin.overview.allClear")}</p>
          ) : (
            <ul className="divide-y divide-line">
              {pendingDocs.map((document) => (
                <li key={document.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="text-sm font-medium text-petrol-900">{document.guideProfile.displayName}</p>
                    <p className="text-xs text-muted">
                      {document.type.replaceAll("_", " ").toLowerCase()} · {formatDate(document.createdAt, locale)}
                    </p>
                  </div>
                  <StateBadge t={t} status={document.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title={t("admin.overview.recentActivity")}
            action={
              <Link
                href={`/${locale}/dashboard/admin/audit`}
                className="text-xs font-semibold text-petrol-700 hover:underline"
              >
                {t("action.viewAll")}
              </Link>
            }
          />
          {recentAudit.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted">{t("admin.audit.empty")}</p>
          ) : (
            <ul className="divide-y divide-line">
              {recentAudit.map((entry) => (
                <li key={entry.id} className="px-5 py-2.5">
                  <p className="text-sm text-ink">
                    <span className="font-medium">{entry.action}</span>{" "}
                    <span className="text-muted">
                      · {entry.entityType}
                      {entry.actor ? ` · ${entry.actor.firstName} ${entry.actor.lastName}` : ""}
                    </span>
                  </p>
                  <p className="text-xs text-muted">{formatDateTime(entry.createdAt, locale)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
