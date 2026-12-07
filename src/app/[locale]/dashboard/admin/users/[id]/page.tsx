import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, Card, CardHeader, DefinitionList, EmptyState, Table, Td, Th } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/form";
import { deleteUserAction, setUserStatusAction } from "@/lib/actions/admin";
import { StateBadge } from "../../_components";

export const metadata: Metadata = { title: "User detail" };

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      guideProfile: {
        include: {
          baseCity: true,
          documents: { orderBy: { createdAt: "desc" } },
          applications: { orderBy: { createdAt: "desc" }, take: 5, include: { listing: { select: { title: true } } } },
          assignments: { orderBy: { startDate: "desc" }, take: 5 },
        },
      },
      agencyMemberships: { include: { agency: true } },
      subscriptions: { include: { plan: true }, orderBy: { createdAt: "desc" } },
      reviewsWritten: { orderBy: { createdAt: "desc" }, take: 5 },
      auditLogs: { orderBy: { createdAt: "desc" }, take: 10 },
    },
  });

  if (!user) notFound();

  return (
    <div>
      <PageHeader title={`${user.firstName} ${user.lastName}`} description={user.email}>
        <Link
          href={`/${locale}/dashboard/admin/users`}
          className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-petrol-800 hover:bg-petrol-50"
        >
          {t("admin.common.backToList")}
        </Link>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t("admin.users.profile")} />
          <div className="p-5">
            <DefinitionList
              items={[
                { label: t("label.email"), value: user.email },
                { label: t("admin.users.role"), value: t(`label.${user.role.toLowerCase()}` as never) },
                { label: t("label.status"), value: <StateBadge t={t} status={user.status} /> },
                {
                  label: t("admin.users.verified"),
                  value: user.emailVerifiedAt ? formatDate(user.emailVerifiedAt, locale) : t("common.no"),
                },
                { label: t("admin.users.registered"), value: formatDate(user.createdAt, locale) },
                { label: t("admin.users.lastLogin"), value: user.lastLoginAt ? formatDateTime(user.lastLoginAt, locale) : "—" },
                { label: t("label.phone"), value: user.phone ?? "—" },
                { label: t("label.language"), value: user.locale.toUpperCase() },
              ]}
            />
            <p className="mt-4 rounded-lg border border-line bg-sand/60 px-3 py-2 text-xs text-muted">
              {t("admin.users.impersonateNote")}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <ActionForm
                action={setUserStatusAction}
                locale={locale}
                submitLabel={user.status === "SUSPENDED" ? t("admin.users.reactivate") : t("admin.users.suspend")}
                submitVariant={user.status === "SUSPENDED" ? "secondary" : "danger"}
                submitSize="sm"
                hidden={{ userId: user.id, decision: user.status === "SUSPENDED" ? "REACTIVATE" : "SUSPEND" }}
                className="space-y-0"
              >
                <span className="sr-only">{t("admin.users.suspend")}</span>
              </ActionForm>
              {user.role !== "ADMIN" ? (
                <ActionForm
                  action={deleteUserAction}
                  locale={locale}
                  submitLabel={t("admin.users.delete")}
                  submitVariant="danger"
                  submitSize="sm"
                  hidden={{ userId: user.id }}
                  className="space-y-0"
                >
                  <span className="sr-only">{t("admin.users.deleteConfirm")}</span>
                </ActionForm>
              ) : null}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("label.subscription")} />
          <div className="p-5">
            {user.subscriptions.length === 0 ? (
              <p className="text-sm text-muted">{t("admin.subscriptions.noSubscriptions")}</p>
            ) : (
              <ul className="space-y-3">
                {user.subscriptions.map((subscription) => (
                  <li key={subscription.id} className="rounded-lg border border-line p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-petrol-900">{subscription.plan.nameEn}</p>
                      <StateBadge t={t} status={subscription.status} />
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {formatMoney(subscription.plan.priceMonthlyCents, locale)} / {t("label.perMonth")} ·{" "}
                      {subscription.provider}
                    </p>
                    {subscription.promoGrant ? <Badge tone="orange">{t("admin.subscriptions.promo")}</Badge> : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      {user.guideProfile ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader
              title={t("admin.users.guideProfile")}
              action={
                <Link
                  href={`/${locale}/guides/${user.guideProfile.id}`}
                  className="text-xs font-semibold text-petrol-700 hover:underline"
                >
                  {t("admin.common.viewPublic")}
                </Link>
              }
            />
            <div className="p-5">
              <DefinitionList
                items={[
                  { label: t("guide.profile.professionalTitle"), value: user.guideProfile.professionalTitle ?? "—" },
                  { label: t("guide.profile.baseCity"), value: user.guideProfile.baseCity?.nameEn ?? "—" },
                  { label: t("label.dailyRate"), value: user.guideProfile.dailyRateCents ? formatMoney(user.guideProfile.dailyRateCents, locale) : "—" },
                  { label: t("admin.verification.status"), value: <StateBadge t={t} status={user.guideProfile.verificationStatus} /> },
                  { label: t("label.availability"), value: user.guideProfile.visibleInSearch ? t("common.yes") : t("common.no") },
                ]}
              />
              <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted">
                {t("guide.verification.documents")}
              </h3>
              {user.guideProfile.documents.length === 0 ? (
                <p className="mt-2 text-sm text-muted">{t("guide.verification.noDocuments")}</p>
              ) : (
                <ul className="mt-2 divide-y divide-line">
                  {user.guideProfile.documents.map((document) => (
                    <li key={document.id} className="flex items-center justify-between gap-2 py-2">
                      <span className="text-sm text-ink">{document.type.replaceAll("_", " ").toLowerCase()}</span>
                      <StateBadge t={t} status={document.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title={t("guide.nav.assignments")} />
            <div className="p-5">
              {user.guideProfile.assignments.length === 0 ? (
                <EmptyState title={t("empty.noAssignments")} />
              ) : (
                <ul className="divide-y divide-line">
                  {user.guideProfile.assignments.map((assignment) => (
                    <li key={assignment.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                      <span>
                        {formatDate(assignment.startDate, locale)} – {formatDate(assignment.endDate, locale)}
                      </span>
                      <StateBadge t={t} status={assignment.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      ) : null}

      {user.agencyMemberships.length > 0 ? (
        <Card className="mt-4">
          <CardHeader title={t("admin.users.agency")} />
          <Table>
            <thead>
              <tr>
                <Th>{t("admin.agencies.company")}</Th>
                <Th>{t("admin.users.role")}</Th>
                <Th>{t("label.status")}</Th>
              </tr>
            </thead>
            <tbody>
              {user.agencyMemberships.map((membership) => (
                <tr key={membership.id}>
                  <Td>{membership.agency.name}</Td>
                  <Td>{membership.role}</Td>
                  <Td>
                    <StateBadge t={t} status={membership.agency.verificationStatus} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("admin.audit.title")} />
          <ul className="divide-y divide-line">
            {user.auditLogs.map((entry) => (
              <li key={entry.id} className="px-5 py-2.5">
                <p className="text-sm text-ink">{entry.action}</p>
                <p className="text-xs text-muted">{formatDateTime(entry.createdAt, locale)}</p>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title={t("guide.nav.applications")} />
          <div className="p-5">
            {!user.guideProfile || user.guideProfile.applications.length === 0 ? (
              <p className="text-sm text-muted">{t("empty.noApplications")}</p>
            ) : (
              <ul className="divide-y divide-line">
                {user.guideProfile.applications.map((application) => (
                  <li key={application.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="truncate">{application.listing.title}</span>
                    <StateBadge t={t} status={application.status} />
                  </li>
                ))}
              </ul>
            )}
            <Alert tone="info">{t("admin.users.deleteConfirm")}</Alert>
          </div>
        </Card>
      </div>
    </div>
  );
}
