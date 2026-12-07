import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { getAgencySubscription } from "@/lib/queries/billing";
import { formatDate, formatDateTime, todayUtc } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { statusLabel } from "@/lib/status";
import { PageHeader } from "@/components/layout/site-chrome";
import {
  Alert,
  Badge,
  ButtonLink,
  Card,
  CardHeader,
  EmptyState,
  StatCard,
  Table,
  Td,
  Th,
} from "@/components/ui/primitives";

export default async function AgencyOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const ctx = await requireAgency(locale);

  const [agency, activeListings, applications, pendingOffers, confirmed, favorites, upcoming, recentApplications, recentMessages, subscription, unreadMessages] =
    await Promise.all([
      prisma.agency.findUnique({
        where: { id: ctx.agencyId },
        include: { destinations: true, logo: { select: { id: true } } },
      }),
      prisma.jobListing.count({
        where: { agencyId: ctx.agencyId, status: "PUBLISHED", deletedAt: null },
      }),
      prisma.application.count({
        where: {
          listing: { agencyId: ctx.agencyId },
          status: { in: ["SUBMITTED", "VIEWED", "SHORTLISTED"] },
        },
      }),
      prisma.offer.count({
        where: { agencyId: ctx.agencyId, status: { in: ["SENT", "VIEWED"] } },
      }),
      prisma.assignment.count({
        where: { agencyId: ctx.agencyId, status: { in: ["ACCEPTED", "CONFIRMED", "IN_PROGRESS"] } },
      }),
      prisma.favorite.count({ where: { agencyId: ctx.agencyId } }),
      prisma.assignment.findMany({
        where: {
          agencyId: ctx.agencyId,
          status: { in: ["CONFIRMED", "IN_PROGRESS"] },
          endDate: { gte: todayUtc() },
        },
        include: { guideProfile: true },
        orderBy: { startDate: "asc" },
        take: 3,
      }),
      prisma.application.findMany({
        where: { listing: { agencyId: ctx.agencyId } },
        include: {
          guideProfile: true,
          listing: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.message.findMany({
        where: { conversation: { agencyId: ctx.agencyId }, hiddenByAdmin: false },
        include: {
          sender: { select: { firstName: true, lastName: true } },
          conversation: { select: { id: true, guideProfile: { select: { displayName: true } } } },
        },
        orderBy: { createdAt: "desc" },
        take: 4,
      }),
      getAgencySubscription(ctx.agencyId),
      prisma.message.count({
        where: {
          conversation: { agencyId: ctx.agencyId },
          readAt: null,
          hiddenByAdmin: false,
          senderId: { not: ctx.user.id },
        },
      }),
    ]);

  if (!agency) notFound();

  const verification = statusLabel(t, agency.verificationStatus);
  const profileFields = [
    Boolean(agency.registrationNumber),
    Boolean(agency.website),
    Boolean(agency.description),
    Boolean(agency.logoFileId),
    agency.destinations.length > 0,
  ];
  const profilePercent = Math.round(
    (profileFields.filter(Boolean).length / profileFields.length) * 100,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("agency.overview.welcome", { name: ctx.user.firstName })}
        description={t("agency.overview.subtitle")}
      >
        <ButtonLink href={`/${locale}/dashboard/agency/discover`} variant="outline">
          {t("agency.overview.searchGuides")}
        </ButtonLink>
        <ButtonLink href={`/${locale}/dashboard/agency/listings/new`}>
          {t("agency.overview.newListings")}
        </ButtonLink>
      </PageHeader>

      {agency.demoData ? (
        <Alert tone="warning" title={t("common.demo")}>
          {t("agency.overview.demoNotice")}
        </Alert>
      ) : null}

      <section aria-label={t("label.overview")} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label={t("agency.overview.activeListings")} value={activeListings} href={`/${locale}/dashboard/agency/listings`} />
        <StatCard label={t("agency.overview.applications")} value={applications} href={`/${locale}/dashboard/agency/applications`} />
        <StatCard label={t("agency.overview.pendingOffers")} value={pendingOffers} href={`/${locale}/dashboard/agency/offers`} />
        <StatCard label={t("agency.overview.confirmed")} value={confirmed} href={`/${locale}/dashboard/agency/assignments`} />
        <StatCard label={t("agency.overview.favorites")} value={favorites} href={`/${locale}/dashboard/agency/favorites`} />
        <StatCard label={t("agency.overview.unreadMessages")} value={unreadMessages} href={`/${locale}/dashboard/agency/messages`} />
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title={t("agency.overview.recentApplications")}
            action={
              <Link
                href={`/${locale}/dashboard/agency/applications`}
                className="text-xs font-semibold text-petrol-700 hover:underline"
              >
                {t("action.viewAll")}
              </Link>
            }
          />
          {recentApplications.length === 0 ? (
            <div className="p-5">
              <EmptyState title={t("agency.overview.noApplications")} />
            </div>
          ) : (
            <Table caption={t("agency.overview.recentApplications")}>
              <thead>
                <tr>
                  <Th>{t("agency.applications.guideLabel")}</Th>
                  <Th>{t("agency.applications.listingLabel")}</Th>
                  <Th>{t("agency.applications.requestedRate")}</Th>
                  <Th>{t("label.status")}</Th>
                </tr>
              </thead>
              <tbody>
                {recentApplications.map((application) => {
                  const status = statusLabel(t, application.status);
                  return (
                    <tr key={application.id}>
                      <Td>
                        <Link
                          href={`/${locale}/guides/${application.guideProfileId}`}
                          className="font-medium text-petrol-800 hover:underline"
                        >
                          {application.guideProfile.displayName}
                        </Link>
                      </Td>
                      <Td>
                        <Link
                          href={`/${locale}/dashboard/agency/listings/${application.listing.id}`}
                          className="text-slate-700 hover:underline"
                        >
                          {application.listing.title}
                        </Link>
                      </Td>
                      <Td>{formatMoney(application.requestedRateCents, locale)}</Td>
                      <Td>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader title={t("agency.overview.recentMessages")} />
          {recentMessages.length === 0 ? (
            <div className="p-5">
              <EmptyState title={t("agency.overview.noMessages")} />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {recentMessages.map((message) => (
                <li key={message.id} className="px-5 py-3">
                  <Link
                    href={`/${locale}/dashboard/agency/messages/${message.conversation.id}`}
                    className="block hover:underline"
                  >
                    <p className="text-sm font-medium text-petrol-900">
                      {message.conversation.guideProfile.displayName}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted">{message.body}</p>
                    <p className="mt-1 text-[0.6875rem] text-slate-400">
                      {message.sender.firstName} {message.sender.lastName} ·{" "}
                      {formatDateTime(message.createdAt, locale)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title={t("agency.overview.upcoming")}
            action={
              <Link
                href={`/${locale}/dashboard/agency/assignments`}
                className="text-xs font-semibold text-petrol-700 hover:underline"
              >
                {t("action.viewAll")}
              </Link>
            }
          />
          {upcoming.length === 0 ? (
            <div className="p-5">
              <EmptyState title={t("agency.overview.noUpcoming")} />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {upcoming.map((assignment) => (
                <li key={assignment.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div>
                    <p className="text-sm font-medium text-petrol-900">
                      {assignment.guideProfile.displayName}
                    </p>
                    <p className="text-xs text-muted">
                      {formatDate(assignment.startDate, locale)} – {formatDate(assignment.endDate, locale)}
                    </p>
                  </div>
                  <p className="text-xs text-muted">
                    {t("agency.overview.upcomingAssignment", {
                      date: formatDate(assignment.startDate, locale),
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t("agency.overview.verification")} />
            <div className="space-y-3 px-5 py-4">
              <Badge tone={verification.tone}>{verification.label}</Badge>
              <p className="text-xs text-muted">
                {agency.verifiedAt
                  ? t("agency.company.verifiedOn", { date: formatDate(agency.verifiedAt, locale) })
                  : t("agency.company.verificationHelp")}
              </p>
              <Link
                href={`/${locale}/dashboard/agency/company`}
                className="text-xs font-semibold text-petrol-700 hover:underline"
              >
                {t("agency.overview.manage")}
              </Link>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("agency.overview.subscription")} />
            <div className="space-y-2 px-5 py-4 text-sm">
              <p className="font-medium text-petrol-900">
                {subscription ? (locale === "tr" ? subscription.plan.nameTr : subscription.plan.nameEn) : t("label.none")}
              </p>
              {subscription ? (
                <>
                  <p className="text-xs text-muted">
                    {t("agency.subscription.renews")}: {formatDate(subscription.currentPeriodEnd, locale)}
                  </p>
                  {subscription.plan.commissionRateBp !== null ? (
                    <p className="text-xs text-muted">
                      {t("agency.subscription.commissionRate")}:{" "}
                      {(subscription.plan.commissionRateBp / 100).toFixed(
                        subscription.plan.commissionRateBp % 100 === 0 ? 0 : 2,
                      )}
                      %
                    </p>
                  ) : null}
                </>
              ) : null}
              <Link
                href={`/${locale}/dashboard/agency/subscription`}
                className="inline-block text-xs font-semibold text-petrol-700 hover:underline"
              >
                {t("agency.overview.manage")}
              </Link>
            </div>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader
          title={t("agency.overview.profileTasks")}
          description={profilePercent === 100 ? t("agency.overview.profileComplete") : t("agency.overview.completeProfileHint")}
        />
        <div className="px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-sand-dark">
              <div
                className="h-2 rounded-full bg-petrol-600"
                style={{ width: `${profilePercent}%` }}
                role="progressbar"
                aria-valuenow={profilePercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t("label.profileCompletion")}
              />
            </div>
            <span className="text-xs font-semibold text-petrol-900">{profilePercent}%</span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <ButtonLink href={`/${locale}/dashboard/agency/company`} variant="outline" size="sm">
              {t("agency.company.title")}
            </ButtonLink>
            <Link
              href={`/${locale}/dashboard/agency/favorites`}
              className="text-xs font-semibold text-petrol-700 hover:underline"
            >
              {t("agency.discover.viewSaved")}
            </Link>
          </div>
        </div>
      </Card>

      <p className="text-xs text-muted">{t("agency.analytics.privacyNote")}</p>
    </div>
  );
}
