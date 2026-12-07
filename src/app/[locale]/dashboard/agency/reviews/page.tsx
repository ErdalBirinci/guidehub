import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { getAgencyRatings } from "@/lib/queries/guides";
import { firstParam } from "@/lib/search-params";
import { formatDateRange } from "@/lib/dates";
import { Badge, Card, EmptyState, Stars } from "@/components/ui/primitives";
import { PageHeader } from "@/components/layout/site-chrome";

type ReviewRow = {
  id: string;
  overall: number;
  comment: string | null;
  professionalism: number;
  punctuality: number;
  communication: number;
  languageSkill: number;
  localKnowledge: number;
  counterpart: string;
  guideId: string | null;
  startDate: Date;
  endDate: Date;
};

export default async function AgencyReviewsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const ctx = await requireAgency(locale);
  const sp = await searchParams;
  const tab = firstParam(sp, "tab") === "given" ? "given" : "received";

  const members = await prisma.agencyMember.findMany({
    where: { agencyId: ctx.agencyId },
    select: { userId: true },
  });
  const memberIds = members.map((member) => member.userId);

  const [rating, received, given] = await Promise.all([
    getAgencyRatings([ctx.agencyId]),
    prisma.review.findMany({
      where: { agencyId: ctx.agencyId, direction: "GUIDE_TO_AGENCY", status: "PUBLISHED" },
      include: {
        author: { select: { firstName: true, lastName: true } },
        assignment: { select: { startDate: true, endDate: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.review.findMany({
      where: { authorId: { in: memberIds }, direction: "AGENCY_TO_GUIDE", status: "PUBLISHED" },
      include: {
        guideProfile: { select: { id: true, displayName: true } },
        assignment: { select: { startDate: true, endDate: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  const summary = rating.get(ctx.agencyId) ?? { average: null, count: 0 };

  const rows: ReviewRow[] =
    tab === "given"
      ? given.map((review) => ({
          id: review.id,
          overall: review.overall,
          comment: review.comment,
          professionalism: review.professionalism,
          punctuality: review.punctuality,
          communication: review.communication,
          languageSkill: review.languageSkill,
          localKnowledge: review.localKnowledge,
          counterpart: review.guideProfile?.displayName ?? "—",
          guideId: review.guideProfile?.id ?? null,
          startDate: review.assignment.startDate,
          endDate: review.assignment.endDate,
        }))
      : received.map((review) => ({
          id: review.id,
          overall: review.overall,
          comment: review.comment,
          professionalism: review.professionalism,
          punctuality: review.punctuality,
          communication: review.communication,
          languageSkill: review.languageSkill,
          localKnowledge: review.localKnowledge,
          counterpart: `${review.author.firstName} ${review.author.lastName}`,
          guideId: null,
          startDate: review.assignment.startDate,
          endDate: review.assignment.endDate,
        }));

  const tabs = [
    { key: "received", href: `/${locale}/dashboard/agency/reviews`, label: t("agency.reviews.received") },
    { key: "given", href: `/${locale}/dashboard/agency/reviews?tab=given`, label: t("agency.reviews.given") },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t("agency.reviews.title")} description={t("agency.reviews.subtitle")} />

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted">{t("agency.reviews.received")}</p>
            <p className="mt-1 text-3xl font-semibold text-petrol-900">
              {summary.average ? summary.average.toFixed(1) : "—"}
            </p>
          </div>
          <Stars rating={summary.average} count={summary.count} size="md" />
          <p className="ml-auto max-w-md text-xs text-muted">{t("agency.reviews.eligibility")}</p>
        </div>
      </Card>

      <div className="flex gap-1 border-b border-line">
        {tabs.map((entry) => (
          <Link
            key={entry.key}
            href={entry.href}
            aria-current={tab === entry.key ? "page" : undefined}
            className={`border-b-2 px-3 py-2 text-sm font-medium ${
              tab === entry.key
                ? "border-petrol-800 text-petrol-900"
                : "border-transparent text-muted hover:text-petrol-800"
            }`}
          >
            {entry.label}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={tab === "given" ? t("agency.reviews.givenEmpty") : t("agency.reviews.receivedEmpty")}
          action={
            <Link
              href={`/${locale}/dashboard/agency/assignments`}
              className="text-sm font-semibold text-petrol-700 underline"
            >
              {t("agency.reviews.openAssignments")}
            </Link>
          }
        />
      ) : (
        <ul className="space-y-3">
          {rows.map((review) => (
            <li key={review.id}>
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Stars rating={review.overall} />
                      <Badge tone="neutral">
                        {t("agency.reviews.overall")}: {review.overall}/5
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {tab === "given"
                        ? t("agency.reviews.byGuide", { name: review.counterpart })
                        : t("agency.reviews.byAuthor", { name: review.counterpart })}
                    </p>
                    <p className="text-[0.6875rem] text-slate-400">
                      {t("agency.reviews.assignmentRef", {
                        dates: formatDateRange(review.startDate, review.endDate, locale),
                      })}
                    </p>
                  </div>
                  {tab === "given" && review.guideId ? (
                    <Link
                      href={`/${locale}/guides/${review.guideId}`}
                      className="text-xs font-semibold text-petrol-700 hover:underline"
                    >
                      {t("action.viewProfile")}
                    </Link>
                  ) : null}
                </div>

                {review.comment ? (
                  <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{review.comment}</p>
                ) : null}

                <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 border-t border-line pt-3 text-xs sm:grid-cols-3">
                  {[
                    { label: t("guide.reviews.professionalism"), value: review.professionalism },
                    { label: t("guide.reviews.punctuality"), value: review.punctuality },
                    { label: t("guide.reviews.communication"), value: review.communication },
                    { label: t("guide.reviews.language"), value: review.languageSkill },
                    { label: t("guide.reviews.knowledge"), value: review.localKnowledge },
                  ].map((item) => (
                    <div key={item.label} className="flex justify-between gap-2">
                      <dt className="text-muted">{item.label}</dt>
                      <dd className="font-medium text-ink">{item.value}/5</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
