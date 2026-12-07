import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { ReportStatus } from "@prisma/client";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/layout/site-chrome";
import { Badge, Card, EmptyState, Select, Table, Td, Textarea, Th } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { resolveReportAction } from "@/lib/actions/admin";
import { FilterField, FilterForm, StateBadge, firstValue } from "../_components";

export const metadata: Metadata = { title: "Reports" };

export default async function AdminReportsPage({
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
  const view = firstValue(sp.view) || "open";
  const basePath = `/${locale}/dashboard/admin/reports`;

  const reports = await prisma.report.findMany({
    where:
      status
        ? { status: status as ReportStatus }
        : view === "all"
          ? {}
          : { status: { in: ["OPEN", "REVIEWING"] } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      reporter: { select: { firstName: true, lastName: true, email: true } },
      handledBy: { select: { firstName: true, lastName: true } },
    },
  });

  return (
    <div>
      <PageHeader title={t("admin.reports.title")} description={t("admin.reports.subtitle")}>
        <div className="flex gap-2">
          <Link
            href={`${basePath}?view=open`}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              view === "open" && !status ? "border-petrol-800 bg-petrol-800 text-white" : "border-line text-petrol-800"
            }`}
          >
            {t("admin.reports.open")}
          </Link>
          <Link
            href={`${basePath}?view=all`}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              view === "all" && !status ? "border-petrol-800 bg-petrol-800 text-white" : "border-line text-petrol-800"
            }`}
          >
            {t("admin.reports.all")}
          </Link>
        </div>
      </PageHeader>

      <FilterForm
        action={basePath}
        submitLabel={t("action.filters")}
        resetHref={basePath}
        resetLabel={t("action.resetFilters")}
      >
        <FilterField htmlFor="status" label={t("admin.support.status")}>
          <Select id="status" name="status" defaultValue={status}>
            <option value="">{t("admin.reports.open")}</option>
            <option value="OPEN">{t("status.open")}</option>
            <option value="REVIEWING">{t("status.reviewing")}</option>
            <option value="RESOLVED">{t("status.resolved")}</option>
            <option value="DISMISSED">{t("status.dismissed")}</option>
          </Select>
        </FilterField>
      </FilterForm>

      {reports.length === 0 ? (
        <EmptyState title={t("admin.reports.empty")} />
      ) : (
        <div className="space-y-3">
          {reports.map((report) => (
            <Card key={report.id}>
              <div className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-petrol-900">
                      {report.reason}{" "}
                      <Badge tone="neutral">{report.targetType.replaceAll("_", " ").toLowerCase()}</Badge>
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {t("admin.reports.reporter")}:{" "}
                      {report.reporter ? `${report.reporter.firstName} ${report.reporter.lastName}` : "—"} ·{" "}
                      {formatDateTime(report.createdAt, locale)}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {t("admin.reports.target")}:{" "}
                      {report.targetType === "REVIEW" ? (
                        <Link href={`/${locale}/dashboard/admin/reviews?view=all`} className="text-petrol-700 underline">
                          {report.targetId}
                        </Link>
                      ) : (
                        report.targetId
                      )}
                    </p>
                  </div>
                  <StateBadge t={t} status={report.status} />
                </div>

                {report.details ? (
                  <p className="mt-3 rounded-lg border border-line bg-sand/50 p-3 text-sm text-slate-700">
                    {report.details}
                  </p>
                ) : null}

                {report.resolution ? (
                  <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                    {report.resolution}
                    {report.handledBy ? ` — ${report.handledBy.firstName} ${report.handledBy.lastName}` : ""}
                  </p>
                ) : null}

                {report.status === "OPEN" || report.status === "REVIEWING" ? (
                  <div className="mt-4 rounded-lg border border-line bg-sand/40 p-4">
                    <ActionForm
                      action={resolveReportAction}
                      locale={locale}
                      submitLabel={t("action.confirm")}
                      submitVariant="secondary"
                      submitSize="sm"
                      hidden={{ reportId: report.id }}
                    >
                      <Field label={t("admin.verification.decision")} name="decision" required>
                        <Select id="decision" name="decision" defaultValue="RESOLVED">
                          <option value="REVIEWING">{t("admin.reports.reviewing")}</option>
                          <option value="RESOLVED">{t("admin.reports.resolve")}</option>
                          <option value="DISMISSED">{t("admin.reports.dismiss")}</option>
                        </Select>
                      </Field>
                      <Field label={t("admin.reports.resolution")} name="resolution">
                        <Textarea id="resolution" name="resolution" rows={2} maxLength={2000} />
                      </Field>
                    </ActionForm>
                  </div>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card className="mt-6">
        <Table caption={t("admin.reports.title")}>
          <thead>
            <tr>
              <Th>{t("admin.reports.target")}</Th>
              <Th>{t("admin.reports.reason")}</Th>
              <Th>{t("label.status")}</Th>
              <Th>{t("label.createdAt")}</Th>
            </tr>
          </thead>
          <tbody>
            {reports.map((report) => (
              <tr key={report.id}>
                <Td>
                  {report.targetType.replaceAll("_", " ").toLowerCase()} · {report.targetId.slice(0, 8)}
                </Td>
                <Td>{report.reason}</Td>
                <Td>
                  <StateBadge t={t} status={report.status} />
                </Td>
                <Td>{formatDateTime(report.createdAt, locale)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
