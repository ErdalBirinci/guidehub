import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { formatDate, formatDateRange } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { statusLabel } from "@/lib/status";
import { PageHeader } from "@/components/layout/site-chrome";
import { Badge, ButtonLink, Card, EmptyState, Pagination, StatCard, Table, Td, Th } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/form";
import { withdrawApplicationAction } from "@/lib/actions/guide";

const PAGE_SIZE = 20;

export default async function GuideApplicationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const user = await requireGuide(locale);
  const query = await searchParams;
  const rawPage = Array.isArray(query.page) ? query.page[0] : query.page;
  const page = Math.max(1, Number(rawPage) || 1);

  const [total, acceptedCount, pendingCount] = await Promise.all([
    prisma.application.count({ where: { guideProfileId: user.guideProfileId } }),
    prisma.application.count({ where: { guideProfileId: user.guideProfileId, status: "ACCEPTED" } }),
    prisma.application.count({
      where: {
        guideProfileId: user.guideProfileId,
        status: { in: ["SUBMITTED", "VIEWED", "SHORTLISTED"] },
      },
    }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const applications = await prisma.application.findMany({
    where: { guideProfileId: user.guideProfileId },
    include: {
      listing: {
        include: {
          agency: { select: { name: true, verificationStatus: true } },
          city: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  return (
    <>
      <PageHeader title={t("guide.applications.title")} description={t("guide.applications.subtitle")}>
        <ButtonLink href={`/${locale}/dashboard/guide/opportunities`} variant="outline">
          {t("guide.opportunities.title")}
        </ButtonLink>
      </PageHeader>

      {applications.length === 0 ? (
        <EmptyState
          title={t("guide.applications.empty")}
          description={t("guide.applications.statusHelp")}
          action={
            <ButtonLink href={`/${locale}/dashboard/guide/opportunities`} variant="secondary">
              {t("guide.opportunities.title")}
            </ButtonLink>
          }
        />
      ) : (
        <Card>
          <Table caption={t("guide.applications.title")}>
            <thead>
              <tr>
                <Th>{t("guide.applications.listing")}</Th>
                <Th>{t("guide.opportunities.dates")}</Th>
                <Th>{t("guide.applications.rateLabel")}</Th>
                <Th>{t("guide.applications.status")}</Th>
                <Th>{t("label.actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {applications.map((application) => {
                const status = statusLabel(t, application.status);
                const active = ["SUBMITTED", "VIEWED", "SHORTLISTED"].includes(application.status);
                return (
                  <tr key={application.id}>
                    <Td>
                      <Link
                        href={`/${locale}/dashboard/guide/opportunities/${application.listingId}`}
                        className="font-medium text-petrol-800 hover:underline"
                      >
                        {application.listing.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted">
                        {application.listing.agency.name} ·{" "}
                        {locale === "tr" ? application.listing.city.nameTr : application.listing.city.nameEn}
                      </p>
                      <p className="text-xs text-muted">
                        {t("guide.applications.submitted")}: {formatDate(application.createdAt, locale)}
                      </p>
                    </Td>
                    <Td className="whitespace-nowrap">
                      {formatDateRange(application.listing.startDate, application.listing.endDate, locale)}
                    </Td>
                    <Td className="whitespace-nowrap">{formatMoney(application.requestedRateCents, locale)}</Td>
                    <Td>
                      <Badge tone={status.tone}>{status.label}</Badge>
                      {application.decisionNote ? (
                        <p className="mt-1 max-w-56 text-xs text-muted">{application.decisionNote}</p>
                      ) : null}
                    </Td>
                    <Td>
                      {active ? (
                        <ActionForm
                          action={withdrawApplicationAction}
                          locale={locale}
                          hidden={{ applicationId: application.id }}
                          submitLabel={t("guide.applications.withdraw")}
                          submitVariant="secondary"
                          submitSize="sm"
                          className="!space-y-0"
                        >
                          <span className="hidden" />
                        </ActionForm>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <div className="border-t border-line px-4 py-3">
            <Pagination
              page={page}
              totalPages={totalPages}
              buildHref={(target) => `/${locale}/dashboard/guide/applications?page=${target}`}
              labels={{
                previous: t("pagination.previous"),
                next: t("pagination.next"),
                page: t("label.page"),
              }}
            />
          </div>
        </Card>
      )}

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <StatCard label={t("guide.applications.title")} value={total} hint={t("guide.applications.subtitle")} />
        <StatCard label={t("status.accepted")} value={acceptedCount} hint={t("guide.applications.accepted")} />
        <StatCard label={t("label.pending")} value={pendingCount} hint={t("guide.applications.statusHelp")} />
      </div>
    </>
  );
}
