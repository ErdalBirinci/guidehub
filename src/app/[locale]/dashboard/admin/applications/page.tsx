import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { ApplicationStatus, Prisma } from "@prisma/client";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { PageHeader } from "@/components/layout/site-chrome";
import { ButtonLink, Card, EmptyState, Select, Table, Td, Th } from "@/components/ui/primitives";
import { AdminPagination, FilterField, FilterForm, StateBadge, firstValue, pageNumber } from "../_components";

export const metadata: Metadata = { title: "Applications" };

const PAGE_SIZE = 20;

export default async function AdminApplicationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const status = firstValue(sp.status);
  const page = pageNumber(sp.page);
  const basePath = `/${locale}/dashboard/admin/applications`;

  const where: Prisma.ApplicationWhereInput = {
    ...(status ? { status: status as ApplicationStatus } : {}),
  };

  const [total, applications] = await Promise.all([
    prisma.application.count({ where }),
    prisma.application.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        listing: { select: { id: true, title: true, status: true, agency: { select: { name: true } } } },
        guideProfile: { select: { id: true, displayName: true, verificationStatus: true } },
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <PageHeader title={t("admin.applications.title")} description={t("admin.applications.subtitle")}>
        <ButtonLink href="/api/admin/export?type=applications" variant="outline" size="sm">
          {t("action.exportCsv")}
        </ButtonLink>
      </PageHeader>

      <FilterForm
        action={basePath}
        submitLabel={t("action.filters")}
        resetHref={basePath}
        resetLabel={t("action.resetFilters")}
      >
        <FilterField htmlFor="status" label={t("label.status")}>
          <Select id="status" name="status" defaultValue={status}>
            <option value="">{t("admin.common.all")}</option>
            <option value="SUBMITTED">{t("status.submitted")}</option>
            <option value="VIEWED">{t("status.viewed")}</option>
            <option value="SHORTLISTED">{t("status.shortlisted")}</option>
            <option value="ACCEPTED">{t("status.accepted")}</option>
            <option value="REJECTED">{t("label.rejected")}</option>
            <option value="WITHDRAWN">{t("status.withdrawn")}</option>
          </Select>
        </FilterField>
      </FilterForm>

      <p className="mb-3 text-xs text-muted">{t("admin.common.total")}: {total}</p>

      {applications.length === 0 ? (
        <EmptyState title={t("empty.noApplications")} />
      ) : (
        <Card>
          <Table caption={t("admin.applications.title")}>
            <thead>
              <tr>
                <Th>{t("admin.applications.guide")}</Th>
                <Th>{t("admin.applications.listing")}</Th>
                <Th>{t("admin.applications.agency")}</Th>
                <Th>{t("agency.applications.requestedRate")}</Th>
                <Th>{t("label.date")}</Th>
                <Th>{t("label.status")}</Th>
              </tr>
            </thead>
            <tbody>
              {applications.map((application) => (
                <tr key={application.id}>
                  <Td>
                    <span className="font-medium text-petrol-900">{application.guideProfile.displayName}</span>
                    <span className="block text-xs">
                      <StateBadge t={t} status={application.guideProfile.verificationStatus} />
                    </span>
                  </Td>
                  <Td className="max-w-[280px]">
                    <span className="line-clamp-2">{application.listing.title}</span>
                    <span className="mt-1 block">
                      <StateBadge t={t} status={application.listing.status} />
                    </span>
                  </Td>
                  <Td>{application.listing.agency.name}</Td>
                  <Td>{formatMoney(application.requestedRateCents, locale)}</Td>
                  <Td>{formatDate(application.createdAt, locale)}</Td>
                  <Td>
                    <StateBadge t={t} status={application.status} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      <div className="mt-4">
        <AdminPagination path={basePath} searchParams={sp} page={page} totalPages={totalPages} t={t} />
      </div>
    </div>
  );
}
