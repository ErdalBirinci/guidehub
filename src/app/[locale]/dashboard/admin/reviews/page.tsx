import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { PageHeader } from "@/components/layout/site-chrome";
import { Badge, Card, EmptyState, Stars, Table, Td, Th } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/form";
import { moderateReviewAction } from "@/lib/actions/admin";
import { StateBadge, firstValue } from "../_components";

export const metadata: Metadata = { title: "Review moderation" };

export default async function AdminReviewsPage({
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
  const view = firstValue(sp.view) || "reported";

  const reviews = await prisma.review.findMany({
    where: view === "all" ? {} : { status: { in: ["FLAGGED", "HIDDEN"] } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      author: { select: { firstName: true, lastName: true, email: true } },
      guideProfile: { select: { displayName: true } },
      agency: { select: { name: true } },
      assignment: { select: { id: true, startDate: true, endDate: true } },
    },
  });

  const reports = await prisma.report.findMany({
    where: { targetType: "REVIEW", status: { in: ["OPEN", "REVIEWING"] } },
    take: 50,
    orderBy: { createdAt: "desc" },
  });
  const reportedReviewIds = new Set(reports.map((report) => report.targetId));

  return (
    <div>
      <PageHeader title={t("admin.reviews.title")} description={t("admin.reviews.subtitle")}>
        <div className="flex gap-2">
          <a
            href={`/${locale}/dashboard/admin/reviews?view=reported`}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              view === "reported" ? "border-petrol-800 bg-petrol-800 text-white" : "border-line text-petrol-800"
            }`}
          >
            {t("admin.reviews.reported")}
          </a>
          <a
            href={`/${locale}/dashboard/admin/reviews?view=all`}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              view === "all" ? "border-petrol-800 bg-petrol-800 text-white" : "border-line text-petrol-800"
            }`}
          >
            {t("admin.reviews.all")}
          </a>
        </div>
      </PageHeader>

      {reviews.length === 0 ? (
        <EmptyState title={t("admin.reviews.empty")} description={t("admin.overview.allClear")} />
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => (
            <Card key={review.id}>
              <div className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-petrol-900">
                      {review.direction === "AGENCY_TO_GUIDE"
                        ? `${review.agency?.name ?? "—"} → ${review.guideProfile?.displayName ?? "—"}`
                        : `${review.author.firstName} ${review.author.lastName} → ${review.agency?.name ?? "—"}`}
                    </p>
                    <p className="text-xs text-muted">
                      {formatDate(review.createdAt, locale)} · {review.direction.replaceAll("_", " ").toLowerCase()}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Stars rating={review.overall} />
                    <StateBadge t={t} status={review.status} />
                    {reportedReviewIds.has(review.id) ? <Badge tone="danger">{t("admin.reviews.reported")}</Badge> : null}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-700 sm:grid-cols-3">
                  <span>{t("guide.reviews.professionalism")}: {review.professionalism}/5</span>
                  <span>{t("guide.reviews.punctuality")}: {review.punctuality}/5</span>
                  <span>{t("guide.reviews.communication")}: {review.communication}/5</span>
                  <span>{t("guide.reviews.language")}: {review.languageSkill}/5</span>
                  <span>{t("guide.reviews.knowledge")}: {review.localKnowledge}/5</span>
                  <span>{t("guide.reviews.overall")}: {review.overall}/5</span>
                </div>

                {review.comment ? (
                  <p className="mt-3 rounded-lg border border-line bg-sand/50 p-3 text-sm text-slate-700">
                    {review.comment}
                  </p>
                ) : null}

                <div className="mt-4">
                  <ActionForm
                    action={moderateReviewAction}
                    locale={locale}
                    submitLabel={review.status === "HIDDEN" ? t("admin.reviews.restore") : t("admin.reviews.hide")}
                    submitVariant={review.status === "HIDDEN" ? "secondary" : "danger"}
                    submitSize="sm"
                    hidden={{ reviewId: review.id, decision: review.status === "HIDDEN" ? "RESTORE" : "HIDE" }}
                    className="space-y-0"
                  >
                    <span className="sr-only">{t("admin.reviews.hide")}</span>
                  </ActionForm>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card className="mt-6">
        <Table caption={t("admin.reviews.all")}>
          <thead>
            <tr>
              <Th>{t("label.guide")}</Th>
              <Th>{t("label.agency")}</Th>
              <Th>{t("label.rating")}</Th>
              <Th>{t("label.status")}</Th>
              <Th>{t("label.date")}</Th>
            </tr>
          </thead>
          <tbody>
            {reviews.map((review) => (
              <tr key={review.id}>
                <Td>{review.guideProfile?.displayName ?? "—"}</Td>
                <Td>{review.agency?.name ?? "—"}</Td>
                <Td>{review.overall}/5</Td>
                <Td>
                  <StateBadge t={t} status={review.status} />
                </Td>
                <Td>{formatDate(review.createdAt, locale)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
