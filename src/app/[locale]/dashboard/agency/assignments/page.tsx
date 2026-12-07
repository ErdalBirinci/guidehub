import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { formatDateRange } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { statusLabel } from "@/lib/status";
import { formatBasisPoints } from "@/lib/domain/commission";
import { cancelAssignmentAction, completeAssignmentAction, disputeAssignmentAction } from "@/lib/actions/collaboration";
import { PageHeader } from "@/components/layout/site-chrome";
import { ActionForm, Field } from "@/components/ui/form";
import { Badge, Card, EmptyState, Input } from "@/components/ui/primitives";
import { ReviewForm } from "@/components/domain/review-form";

export const metadata = { title: "Assignments" };

export default async function AgencyAssignmentsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const ctx = await requireAgency(locale, "STAFF");
  const t = getTranslator(locale);

  const assignments = await prisma.assignment.findMany({
    where: { agencyId: ctx.agencyId },
    include: {
      guideProfile: true,
      offer: { include: { destinationCity: true } },
      reviews: true,
    },
    orderBy: { startDate: "desc" },
    take: 60,
  });

  const ledgers = await prisma.commissionLedgerEntry.findMany({
    where: { agencyId: ctx.agencyId, assignmentId: { in: assignments.map((assignment) => assignment.id) } },
  });
  const ledgerByAssignment = new Map(ledgers.map((entry) => [entry.assignmentId, entry]));

  const activeStatuses = ["CONFIRMED", "IN_PROGRESS", "ACCEPTED"];
  const upcoming = assignments.filter((assignment) => activeStatuses.includes(assignment.status));
  const past = assignments.filter((assignment) => !activeStatuses.includes(assignment.status));

  const card = (assignment: (typeof assignments)[number]) => {
    const status = statusLabel(t, assignment.status);
    const ledger = ledgerByAssignment.get(assignment.id);
    const completed = assignment.status === "COMPLETED";
    const hasReview = assignment.reviews.some((review) => review.direction === "AGENCY_TO_GUIDE");
    const canComplete = ["CONFIRMED", "IN_PROGRESS"].includes(assignment.status);
    const canCancel = ["ACCEPTED", "CONFIRMED", "IN_PROGRESS"].includes(assignment.status);
    const canDispute = ["CONFIRMED", "IN_PROGRESS"].includes(assignment.status);

    return (
      <li key={assignment.id}>
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-petrol-900">{assignment.guideProfile.displayName}</h2>
                <Badge tone={status.tone}>{status.label}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted">
                {assignment.offer.destinationCity.nameEn} ·{" "}
                {formatDateRange(assignment.startDate, assignment.endDate, locale)}
              </p>
              <Link href={`/${locale}/guides/${assignment.guideProfileId}`} className="mt-1 inline-block text-xs font-medium text-petrol-700 underline">
                {t("action.viewProfile")}
              </Link>
            </div>
            <div className="text-right">
              <p className="text-lg font-semibold text-petrol-900">{formatMoney(assignment.totalAmountCents, locale)}</p>
              <p className="text-xs text-muted">
                {formatMoney(assignment.dailyRateCents, locale)} / {t("label.day")}
              </p>
              {ledger ? (
                <p className="mt-1 text-xs text-muted">
                  {t("agency.assignments.commission")}: {formatMoney(ledger.commissionCents, locale)} (
                  {formatBasisPoints(ledger.rateBp)})
                </p>
              ) : null}
            </div>
          </div>

          <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{assignment.offer.serviceDescription}</p>

          <div className="mt-4 space-y-4 border-t border-line pt-4">
            {canComplete ? (
              <ActionForm
                action={completeAssignmentAction}
                locale={locale}
                submitLabel={t("agency.assignments.complete")}
                submitVariant="secondary"
                submitSize="sm"
                hidden={{ assignmentId: assignment.id }}
                className="!space-y-0"
              />
            ) : null}

            {completed && !hasReview ? (
              <ReviewForm locale={locale} t={t} assignmentId={assignment.id} title={t("agency.assignments.review")} />
            ) : null}
            {completed && hasReview ? <p className="text-xs text-muted">{t("agency.reviews.already")}</p> : null}

            {canCancel || canDispute ? (
              <details className="rounded-lg border border-line p-3">
                <summary className="cursor-pointer text-xs font-semibold text-slate-600">{t("action.manage")}</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {canCancel ? (
                    <ActionForm
                      action={cancelAssignmentAction}
                      locale={locale}
                      submitLabel={t("agency.assignments.cancel")}
                      submitVariant="secondary"
                      submitSize="sm"
                      hidden={{ assignmentId: assignment.id }}
                    >
                      <Field label={t("agency.assignments.cancelReason")} name="reason" required>
                        <Input id="reason" name="reason" required maxLength={200} />
                      </Field>
                    </ActionForm>
                  ) : null}
                  {canDispute ? (
                    <ActionForm
                      action={disputeAssignmentAction}
                      locale={locale}
                      submitLabel={t("agency.assignments.dispute")}
                      submitVariant="secondary"
                      submitSize="sm"
                      hidden={{ assignmentId: assignment.id }}
                    >
                      <Field label={t("agency.assignments.dispute")} name="reason" required>
                        <Input id="reason" name="reason" required minLength={10} maxLength={500} />
                      </Field>
                    </ActionForm>
                  ) : null}
                </div>
              </details>
            ) : null}
          </div>
        </Card>
      </li>
    );
  };

  return (
    <div>
      <PageHeader title={t("agency.assignments.title")} description={t("agency.assignments.subtitle")} />

      {assignments.length === 0 ? (
        <EmptyState title={t("agency.assignments.empty")} description={t("agency.applications.empty")} />
      ) : (
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
              {t("agency.assignments.upcoming")}
            </h2>
            {upcoming.length === 0 ? (
              <p className="text-sm text-muted">{t("agency.overview.noUpcoming")}</p>
            ) : (
              <ul className="space-y-4">{upcoming.map(card)}</ul>
            )}
          </section>
          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
              {t("agency.assignments.past")}
            </h2>
            {past.length === 0 ? (
              <p className="text-sm text-muted">{t("empty.noAssignments")}</p>
            ) : (
              <ul className="space-y-4">{past.map(card)}</ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
