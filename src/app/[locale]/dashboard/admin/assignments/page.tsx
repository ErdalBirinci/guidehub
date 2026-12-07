import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { AssignmentStatus, Prisma } from "@prisma/client";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDateRange } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { formatBasisPoints } from "@/lib/domain/commission";
import { PageHeader } from "@/components/layout/site-chrome";
import { Card, CardHeader, EmptyState, Select, Table, Td, Textarea, Th } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { resolveDisputeAction } from "@/lib/actions/admin";
import { FilterField, FilterForm, StateBadge, firstValue } from "../_components";

export const metadata: Metadata = { title: "Assignments" };

export default async function AdminAssignmentsPage({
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
  const basePath = `/${locale}/dashboard/admin/assignments`;

  const where: Prisma.AssignmentWhereInput = status ? { status: status as AssignmentStatus } : {};

  const assignments = await prisma.assignment.findMany({
    where,
    orderBy: { startDate: "desc" },
    take: 100,
    include: {
      agency: { select: { name: true } },
      guideProfile: { select: { displayName: true } },
      reviews: { select: { direction: true, status: true } },
    },
  });

  const commissionEntries = await prisma.commissionLedgerEntry.findMany({
    where: { assignmentId: { in: assignments.map((assignment) => assignment.id) } },
  });
  const commissionByAssignment = new Map(commissionEntries.map((entry) => [entry.assignmentId, entry]));

  const disputed = assignments.filter((assignment) => assignment.status === "DISPUTED");

  return (
    <div>
      <PageHeader title={t("admin.assignments.title")} description={t("admin.assignments.subtitle")} />

      <FilterForm
        action={basePath}
        submitLabel={t("action.filters")}
        resetHref={basePath}
        resetLabel={t("action.resetFilters")}
      >
        <FilterField htmlFor="status" label={t("label.status")}>
          <Select id="status" name="status" defaultValue={status}>
            <option value="">{t("admin.assignments.all")}</option>
            <option value="CONFIRMED">{t("status.confirmed")}</option>
            <option value="IN_PROGRESS">{t("status.inProgress")}</option>
            <option value="COMPLETED">{t("status.completed")}</option>
            <option value="DISPUTED">{t("status.disputed")}</option>
            <option value="CANCELLED">{t("status.cancelled")}</option>
          </Select>
        </FilterField>
      </FilterForm>

      {disputed.length > 0 ? (
        <Card className="mb-4">
          <CardHeader title={t("admin.assignments.disputed")} />
          <div className="space-y-4 p-5">
            {disputed.map((assignment) => (
              <div key={assignment.id} className="rounded-lg border border-red-200 bg-red-50/50 p-4">
                <p className="text-sm font-medium text-petrol-900">
                  {assignment.guideProfile.displayName} · {assignment.agency.name}
                </p>
                <p className="text-xs text-muted">{formatDateRange(assignment.startDate, assignment.endDate, locale)}</p>
                <p className="mt-2 whitespace-pre-line text-xs text-slate-700">{assignment.disputeReason ?? "—"}</p>
                <div className="mt-3">
                  <ActionForm
                    action={resolveDisputeAction}
                    locale={locale}
                    submitLabel={t("admin.assignments.resolve")}
                    submitVariant="secondary"
                    submitSize="sm"
                    hidden={{ assignmentId: assignment.id }}
                  >
                    <Field label={t("admin.verification.decision")} name="outcome" required>
                      <Select id="outcome" name="outcome" defaultValue="COMPLETED">
                        <option value="COMPLETED">{t("status.completed")}</option>
                        <option value="CANCELLED">{t("status.cancelled")}</option>
                      </Select>
                    </Field>
                    <Field label={t("admin.assignments.resolution")} name="note" required>
                      <Textarea id="note" name="note" rows={2} maxLength={1000} />
                    </Field>
                  </ActionForm>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {assignments.length === 0 ? (
        <EmptyState title={t("empty.noAssignments")} />
      ) : (
        <Card>
          <Table caption={t("admin.assignments.title")}>
            <thead>
              <tr>
                <Th>{t("admin.applications.guide")}</Th>
                <Th>{t("admin.applications.agency")}</Th>
                <Th>{t("admin.common.dates")}</Th>
                <Th>{t("label.total")}</Th>
                <Th>{t("admin.assignments.commission")}</Th>
                <Th>{t("label.status")}</Th>
                <Th>{t("label.reviews")}</Th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((assignment) => {
                const commission = commissionByAssignment.get(assignment.id);
                return (
                  <tr key={assignment.id}>
                    <Td className="font-medium">{assignment.guideProfile.displayName}</Td>
                    <Td>{assignment.agency.name}</Td>
                    <Td className="whitespace-nowrap">
                      {formatDateRange(assignment.startDate, assignment.endDate, locale)}
                    </Td>
                    <Td>{formatMoney(assignment.totalAmountCents, locale)}</Td>
                    <Td>
                      {commission ? (
                        <span className="text-xs">
                          {formatMoney(commission.commissionCents, locale)}
                          <span className="block text-muted">{formatBasisPoints(commission.rateBp)}</span>
                        </span>
                      ) : (
                        "—"
                      )}
                    </Td>
                    <Td>
                      <StateBadge t={t} status={assignment.status} />
                    </Td>
                    <Td>{assignment.reviews.length}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      )}
    </div>
  );
}
