import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { formatDateRange } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { statusLabel } from "@/lib/status";
import { cancelAssignmentAction, completeAssignmentAction, disputeAssignmentAction } from "@/lib/actions/collaboration";
import { PageHeader } from "@/components/layout/site-chrome";
import { ActionForm, Field } from "@/components/ui/form";
import { Badge, Card, EmptyState, Input } from "@/components/ui/primitives";
import { ReviewForm } from "@/components/domain/review-form";

export const metadata = { title: "Assignments" };

export default async function GuideAssignmentsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const user = await requireGuide(locale);
  const t = getTranslator(locale);

  const assignments = await prisma.assignment.findMany({
    where: { guideProfileId: user.guideProfileId },
    include: {
      agency: true,
      offer: { include: { destinationCity: true } },
      reviews: true,
      guideProfile: true,
    },
    orderBy: { startDate: "desc" },
    take: 60,
  });

  const upcoming = assignments.filter((assignment) =>
    ["CONFIRMED", "IN_PROGRESS", "ACCEPTED"].includes(assignment.status),
  );
  const past = assignments.filter((assignment) => !["CONFIRMED", "IN_PROGRESS", "ACCEPTED"].includes(assignment.status));

  const card = (assignment: (typeof assignments)[number]) => {
    const status = statusLabel(t, assignment.status);
    const completed = assignment.status === "COMPLETED";
    const hasReview = assignment.reviews.some((review) => review.direction === "GUIDE_TO_AGENCY");
    const canComplete = ["CONFIRMED", "IN_PROGRESS"].includes(assignment.status);
    const canCancel = ["ACCEPTED", "CONFIRMED", "IN_PROGRESS"].includes(assignment.status);
    const canDispute = ["CONFIRMED", "IN_PROGRESS"].includes(assignment.status);

    return (
      <li key={assignment.id}>
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-petrol-900">{assignment.agency.name}</h2>
                <Badge tone={status.tone}>{status.label}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted">
                {assignment.offer.destinationCity.nameEn} ·{" "}
                {formatDateRange(assignment.startDate, assignment.endDate, locale)}
              </p>
              <Link
                href={`/${locale}/dashboard/guide/messages`}
                className="mt-1 inline-block text-xs font-medium text-petrol-700 underline"
              >
                {t("guide.assignments.contactAgency")}
              </Link>
            </div>
            <div className="text-right">
              <p className="text-lg font-semibold text-petrol-900">{formatMoney(assignment.totalAmountCents, locale)}</p>
              <p className="text-xs text-muted">
                {formatMoney(assignment.dailyRateCents, locale)} / {t("label.day")}
              </p>
            </div>
          </div>

          <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{assignment.offer.serviceDescription}</p>
          <p className="mt-3 rounded-lg border border-line bg-sand/50 px-3 py-2 text-xs text-muted">
            {t("guide.offers.paymentNote")}
          </p>

          <div className="mt-4 space-y-4 border-t border-line pt-4">
            {canComplete ? (
              <ActionForm
                action={completeAssignmentAction}
                locale={locale}
                submitLabel={t("guide.assignments.markComplete")}
                submitVariant="secondary"
                submitSize="sm"
                hidden={{ assignmentId: assignment.id }}
              />
            ) : null}

            {completed && !hasReview ? (
              <ReviewForm
                locale={locale}
                t={t}
                assignmentId={assignment.id}
                title={t("guide.assignments.reviewAgency")}
              />
            ) : null}
            {completed && hasReview ? (
              <p className="text-xs text-muted">{t("agency.reviews.already")}</p>
            ) : null}

            {canCancel || canDispute ? (
              <details className="rounded-lg border border-line p-3">
                <summary className="cursor-pointer text-xs font-semibold text-slate-600">
                  {t("action.manage")}
                </summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {canCancel ? (
                    <ActionForm
                      action={cancelAssignmentAction}
                      locale={locale}
                      submitLabel={t("guide.assignments.cancel")}
                      submitVariant="secondary"
                      submitSize="sm"
                      hidden={{ assignmentId: assignment.id }}
                    >
                      <Field label={t("guide.assignments.cancelReason")} name="reason" required>
                        <Input id="reason" name="reason" required maxLength={200} />
                      </Field>
                    </ActionForm>
                  ) : null}
                  {canDispute ? (
                    <ActionForm
                      action={disputeAssignmentAction}
                      locale={locale}
                      submitLabel={t("guide.assignments.dispute")}
                      submitVariant="secondary"
                      submitSize="sm"
                      hidden={{ assignmentId: assignment.id }}
                    >
                      <Field label={t("guide.assignments.dispute")} name="reason" required>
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
      <PageHeader title={t("guide.assignments.title")} description={t("guide.assignments.subtitle")} />

      {assignments.length === 0 ? (
        <EmptyState
          title={t("guide.assignments.empty")}
          description={t("guide.opportunities.empty")}
          action={
            <Link href={`/${locale}/dashboard/guide/opportunities`} className="text-sm font-semibold text-petrol-700 underline">
              {t("guide.nav.opportunities")}
            </Link>
          }
        />
      ) : (
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
              {t("guide.assignments.upcoming")}
            </h2>
            {upcoming.length === 0 ? (
              <p className="text-sm text-muted">{t("guide.overview.noUpcoming")}</p>
            ) : (
              <ul className="space-y-4">{upcoming.map(card)}</ul>
            )}
          </section>
          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
              {t("guide.assignments.past")}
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
