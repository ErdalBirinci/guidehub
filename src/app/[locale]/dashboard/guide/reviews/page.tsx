import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { formatDateRange } from "@/lib/dates";
import { PageHeader } from "@/components/layout/site-chrome";
import { Badge, Card, CardHeader, EmptyState, Stars } from "@/components/ui/primitives";

export default async function GuideReviewsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const user = await requireGuide(locale);

  const [reviews, aggregate] = await Promise.all([
    prisma.review.findMany({
      where: { guideProfileId: user.guideProfileId, status: "PUBLISHED" },
      include: {
        agency: { select: { name: true } },
        assignment: { select: { startDate: true, endDate: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.review.aggregate({
      where: { guideProfileId: user.guideProfileId, status: "PUBLISHED" },
      _avg: {
        overall: true,
        professionalism: true,
        punctuality: true,
        communication: true,
        languageSkill: true,
        localKnowledge: true,
      },
      _count: { _all: true },
    }),
  ]);

  const criteria = [
    { key: "professionalism", label: t("guide.reviews.professionalism"), value: aggregate._avg.professionalism },
    { key: "punctuality", label: t("guide.reviews.punctuality"), value: aggregate._avg.punctuality },
    { key: "communication", label: t("guide.reviews.communication"), value: aggregate._avg.communication },
    { key: "language", label: t("guide.reviews.language"), value: aggregate._avg.languageSkill },
    { key: "knowledge", label: t("guide.reviews.knowledge"), value: aggregate._avg.localKnowledge },
    { key: "overall", label: t("guide.reviews.overall"), value: aggregate._avg.overall },
  ];

  const average = aggregate._avg.overall ? Math.round(aggregate._avg.overall * 10) / 10 : null;

  return (
    <>
      <PageHeader title={t("guide.reviews.title")} description={t("guide.reviews.subtitle")} />

      <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Card>
          <CardHeader title={t("guide.reviews.average")} />
          <div className="p-5">
            <p className="text-3xl font-semibold text-petrol-900">{average === null ? "—" : average.toFixed(1)}</p>
            <div className="mt-1">
              <Stars rating={average} count={aggregate._count._all} size="md" />
            </div>
            <p className="mt-1 text-xs text-muted">
              {t("guide.reviews.ratingCount", { count: aggregate._count._all })}
            </p>

            <h3 className="mt-5 text-sm font-semibold text-petrol-900">{t("guide.reviews.breakdown")}</h3>
            <ul className="mt-2 space-y-2.5">
              {criteria.map((criterion) => {
                const value = criterion.value ?? 0;
                return (
                  <li key={criterion.key}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700">{criterion.label}</span>
                      <span className="font-medium text-petrol-900">{criterion.value ? value.toFixed(1) : "—"}</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-sand">
                      <div
                        className="h-full rounded-full bg-orange-500"
                        style={{ width: `${(value / 5) * 100}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-xs text-muted">{t("guide.reviews.breakdownHelp")}</p>
          </div>
        </Card>

        <div className="space-y-4">
          {reviews.length === 0 ? (
            <EmptyState title={t("guide.reviews.empty")} description={t("guide.reviews.breakdownHelp")} />
          ) : (
            reviews.map((review) => (
              <Card key={review.id}>
                <div className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-petrol-900">
                        {review.agency?.name ?? t("label.agency")}
                      </p>
                      <p className="text-xs text-muted">
                        {formatDateRange(review.assignment.startDate, review.assignment.endDate, locale)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone="success">✓ {t("guide.reviews.verified")}</Badge>
                      <Stars rating={review.overall} />
                    </div>
                  </div>

                  <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                    {review.comment ? review.comment : <span className="text-muted">{t("guide.reviews.noComment")}</span>}
                  </p>

                  <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-3">
                    {[
                      [t("guide.reviews.professionalism"), review.professionalism],
                      [t("guide.reviews.punctuality"), review.punctuality],
                      [t("guide.reviews.communication"), review.communication],
                      [t("guide.reviews.language"), review.languageSkill],
                      [t("guide.reviews.knowledge"), review.localKnowledge],
                      [t("guide.reviews.overall"), review.overall],
                    ].map(([label, value]) => (
                      <div key={String(label)} className="flex items-center justify-between gap-2">
                        <dt className="text-muted">{label}</dt>
                        <dd className="font-medium text-petrol-900">{value}/5</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </>
  );
}
