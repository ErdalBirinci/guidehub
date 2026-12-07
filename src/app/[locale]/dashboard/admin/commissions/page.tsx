import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { CommissionStatus } from "@prisma/client";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { formatBasisPoints } from "@/lib/domain/commission";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, ButtonLink, Card, EmptyState, Input, Select, Table, Td, Textarea, Th } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { updateCommissionAction } from "@/lib/actions/admin";
import { FilterField, FilterForm, StateBadge, firstValue } from "../_components";

export const metadata: Metadata = { title: "Commission ledger" };

export default async function AdminCommissionsPage({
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
  const basePath = `/${locale}/dashboard/admin/commissions`;

  const entries = await prisma.commissionLedgerEntry.findMany({
    where: status ? { status: status as CommissionStatus } : {},
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  const agencies = await prisma.agency.findMany({
    where: { id: { in: entries.map((entry) => entry.agencyId) } },
    select: { id: true, name: true },
  });
  const agencyById = new Map(agencies.map((agency) => [agency.id, agency.name]));

  const assignments = await prisma.assignment.findMany({
    where: { id: { in: entries.map((entry) => entry.assignmentId) } },
    include: {
      guideProfile: { select: { displayName: true } },
      agency: { select: { name: true } },
    },
  });
  const assignmentById = new Map(assignments.map((assignment) => [assignment.id, assignment]));

  const totals = entries.reduce(
    (acc, entry) => {
      acc.recorded += entry.commissionCents;
      if (entry.status === "PAID") acc.paid += entry.commissionCents;
      if (entry.status === "PENDING" || entry.status === "INVOICED" || entry.status === "DISPUTED") {
        acc.outstanding += entry.commissionCents;
      }
      return acc;
    },
    { recorded: 0, paid: 0, outstanding: 0 },
  );

  return (
    <div>
      <PageHeader title={t("admin.commissions.title")} description={t("admin.commissions.subtitle")}>
        <ButtonLink href="/api/admin/export?type=commissions" variant="outline" size="sm">
          {t("action.exportCsv")}
        </ButtonLink>
      </PageHeader>

      <Alert tone="warning">{t("admin.commissions.outstandingNote")}</Alert>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-muted">{t("admin.commissions.totalRecorded")}</p>
          <p className="mt-1 text-2xl font-semibold text-petrol-900">{formatMoney(totals.recorded, locale)}</p>
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-muted">{t("admin.commissions.totalPaid")}</p>
          <p className="mt-1 text-2xl font-semibold text-petrol-900">{formatMoney(totals.paid, locale)}</p>
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-muted">{t("admin.commissions.totalOutstanding")}</p>
          <p className="mt-1 text-2xl font-semibold text-orange-600">{formatMoney(totals.outstanding, locale)}</p>
        </div>
      </div>

      <div className="mt-4">
        <FilterForm
          action={basePath}
          submitLabel={t("action.filters")}
          resetHref={basePath}
          resetLabel={t("action.resetFilters")}
        >
          <FilterField htmlFor="status" label={t("admin.commissions.filterStatus")}>
            <Select id="status" name="status" defaultValue={status}>
              <option value="">{t("admin.common.all")}</option>
              <option value="PENDING">{t("label.pending")}</option>
              <option value="INVOICED">{t("admin.commissions.statusInvoiced")}</option>
              <option value="PAID">{t("admin.commissions.statusPaid")}</option>
              <option value="WAIVED">{t("status.dismissed")}</option>
              <option value="DISPUTED">{t("status.disputed")}</option>
            </Select>
          </FilterField>
        </FilterForm>
      </div>

      {entries.length === 0 ? (
        <EmptyState title={t("admin.commissions.empty")} />
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => {
            const assignment = assignmentById.get(entry.assignmentId);
            return (
              <Card key={entry.id}>
                <div className="grid gap-4 p-5 lg:grid-cols-[1.3fr_1fr]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-petrol-900">{agencyById.get(entry.agencyId) ?? "—"}</p>
                      {entry.status === "PAID" ? (
                        <Badge tone="success">{t("admin.commissions.statusPaid")}</Badge>
                      ) : entry.status === "INVOICED" ? (
                        <Badge tone="info">{t("admin.commissions.statusInvoiced")}</Badge>
                      ) : (
                        <StateBadge t={t} status={entry.status} />
                      )}
                      <Badge tone="petrol">{entry.agencyPlanCode}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {assignment ? `${assignment.guideProfile.displayName} · ${formatDate(assignment.startDate, locale)} → ${formatDate(assignment.endDate, locale)}` : entry.assignmentId}
                    </p>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                      <dt className="text-muted">{t("admin.commissions.gross")}</dt>
                      <dd>{formatMoney(entry.grossAmountCents, locale)}</dd>
                      <dt className="text-muted">{t("admin.commissions.base")}</dt>
                      <dd>{formatMoney(entry.baseAmountCents, locale)}</dd>
                      <dt className="text-muted">{t("admin.commissions.rate")}</dt>
                      <dd>{formatBasisPoints(entry.rateBp)}</dd>
                      <dt className="text-muted">{t("admin.commissions.amount")}</dt>
                      <dd className="font-semibold">{formatMoney(entry.commissionCents, locale)}</dd>
                      <dt className="text-muted">{t("admin.commissions.reference")}</dt>
                      <dd>{entry.invoiceReference ?? "—"}</dd>
                      <dt className="text-muted">{t("admin.commissions.recorded")}</dt>
                      <dd>{formatDate(entry.createdAt, locale)}</dd>
                    </dl>
                    {entry.notes ? <p className="mt-2 text-xs text-slate-600">{entry.notes}</p> : null}
                  </div>

                  <div className="rounded-lg border border-line bg-sand/40 p-4">
                    {entry.status === "PAID" ? (
                      <p className="text-xs text-muted">{t("admin.commissions.statusUpdated")}</p>
                    ) : (
                      <ActionForm
                        action={updateCommissionAction}
                        locale={locale}
                        submitLabel={t("action.save")}
                        submitVariant="secondary"
                        submitSize="sm"
                        hidden={{ entryId: entry.id }}
                      >
                        <Field label={t("label.status")} name="status" required>
                          <Select id="status" name="status" defaultValue={entry.status === "PENDING" ? "INVOICED" : entry.status}>
                            <option value="PENDING">{t("label.pending")}</option>
                            <option value="INVOICED">{t("admin.commissions.markInvoiced")}</option>
                            <option value="PAID">{t("admin.commissions.markPaid")}</option>
                            <option value="WAIVED">{t("admin.commissions.waive")}</option>
                            <option value="DISPUTED">{t("status.disputed")}</option>
                          </Select>
                        </Field>
                        <Field label={t("admin.commissions.reference")} name="invoiceReference">
                          <Input id="invoiceReference" name="invoiceReference" defaultValue={entry.invoiceReference ?? ""} maxLength={80} />
                        </Field>
                        <Field label={t("admin.common.note")} name="note" hint={t("admin.commissions.note")}>
                          <Textarea id="note" name="note" rows={2} maxLength={1000} />
                        </Field>
                      </ActionForm>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card className="mt-6">
        <Table caption={t("admin.commissions.title")}>
          <thead>
            <tr>
              <Th>{t("admin.commissions.assignment")}</Th>
              <Th>{t("admin.commissions.gross")}</Th>
              <Th>{t("admin.commissions.rate")}</Th>
              <Th>{t("admin.commissions.amount")}</Th>
              <Th>{t("label.status")}</Th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <Td>{entry.assignmentId}</Td>
                <Td>{formatMoney(entry.grossAmountCents, locale)}</Td>
                <Td>{formatBasisPoints(entry.rateBp)}</Td>
                <Td>{formatMoney(entry.commissionCents, locale)}</Td>
                <Td>
                  {entry.status === "PAID" ? (
                    <Badge tone="success">{t("admin.commissions.statusPaid")}</Badge>
                  ) : entry.status === "INVOICED" ? (
                    <Badge tone="info">{t("admin.commissions.statusInvoiced")}</Badge>
                  ) : (
                    <StateBadge t={t} status={entry.status} />
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
