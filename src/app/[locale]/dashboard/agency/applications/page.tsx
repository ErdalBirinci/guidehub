import Link from "next/link";
import { notFound } from "next/navigation";
import type { ApplicationStatus } from "@prisma/client";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { firstParam } from "@/lib/search-params";
import { formatDate, todayUtc } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { statusLabel } from "@/lib/status";
import { PageHeader } from "@/components/layout/site-chrome";
import {
  Badge,
  Button,
  ButtonLink,
  EmptyState,
  Pagination,
  Select,
  Table,
  Td,
  Th,
} from "@/components/ui/primitives";
import { ApplicationActions } from "./application-actions";

const PAGE_SIZE = 20;
const STATUSES = ["SUBMITTED", "VIEWED", "SHORTLISTED", "ACCEPTED", "REJECTED", "WITHDRAWN"] as const;

export default async function AgencyApplicationsPage({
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

  const statusParam = firstParam(sp, "status");
  const status =
    statusParam && (STATUSES as readonly string[]).includes(statusParam)
      ? (statusParam as ApplicationStatus)
      : undefined;
  const listingFilter = firstParam(sp, "listing") ?? "";
  const page = Math.max(1, Number(firstParam(sp, "page") ?? 1) || 1);

  const where = {
    listing: { agencyId: ctx.agencyId, deletedAt: null },
    ...(status ? { status } : {}),
    ...(listingFilter ? { listingId: listingFilter } : {}),
  };

  const [applications, total, agencyListings] = await Promise.all([
    prisma.application.findMany({
      where,
      include: {
        listing: { select: { id: true, title: true, applicationDeadline: true } },
        guideProfile: { select: { id: true, displayName: true, headline: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.application.count({ where }),
    prisma.jobListing.findMany({
      where: { agencyId: ctx.agencyId, deletedAt: null },
      select: { id: true, title: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  const listingIds = [...new Set(applications.map((application) => application.listingId))];
  const accepted = listingIds.length
    ? await prisma.application.findMany({
        where: { listingId: { in: listingIds }, status: "ACCEPTED" },
        select: { listingId: true },
      })
    : [];
  const acceptedListings = new Set(accepted.map((row) => row.listingId));

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const query = (overrides: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (listingFilter) params.set("listing", listingFilter);
    for (const [key, value] of Object.entries(overrides)) {
      if (value !== undefined) params.set(key, String(value));
    }
    const search = params.toString();
    return `/${locale}/dashboard/agency/applications${search ? `?${search}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("agency.applications.title")} description={t("agency.applications.subtitle")}>
        <ButtonLink href={`/${locale}/dashboard/agency/listings`} variant="outline">
          {t("agency.listings.title")}
        </ButtonLink>
      </PageHeader>

      <form
        action={`/${locale}/dashboard/agency/applications`}
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-white px-4 py-3"
      >
        <div>
          <label htmlFor="status" className="mb-1 block text-xs font-semibold text-petrol-900">
            {t("label.status")}
          </label>
          <Select id="status" name="status" defaultValue={status ?? ""} className="w-44 py-2 text-sm">
            <option value="">{t("agency.applications.anyStatus")}</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {statusLabel(t, value).label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="listing" className="mb-1 block text-xs font-semibold text-petrol-900">
            {t("agency.applications.listingLabel")}
          </label>
          <Select id="listing" name="listing" defaultValue={listingFilter} className="w-64 py-2 text-sm">
            <option value="">{t("agency.applications.anyListing")}</option>
            {agencyListings.map((listing) => (
              <option key={listing.id} value={listing.id}>
                {listing.title}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline" size="sm">
          {t("action.filters")}
        </Button>
        <Link
          href={`/${locale}/dashboard/agency/applications`}
          className="text-xs text-muted underline-offset-2 hover:underline"
        >
          {t("action.resetFilters")}
        </Link>
      </form>

      {applications.length === 0 ? (
        <EmptyState
          title={t("agency.applications.empty")}
          description={t("agency.listings.noApplicantsHelp")}
          action={
            <ButtonLink href={`/${locale}/dashboard/agency/listings/new`}>{t("action.newListing")}</ButtonLink>
          }
        />
      ) : (
        <div className="rounded-xl border border-line bg-white">
          <Table caption={t("agency.applications.title")}>
            <thead>
              <tr>
                <Th>{t("agency.applications.candidate")}</Th>
                <Th>{t("agency.applications.listingLabel")}</Th>
                <Th>{t("agency.applications.requestedRate")}</Th>
                <Th>{t("agency.applications.availability")}</Th>
                <Th>{t("label.status")}</Th>
                <Th>{t("action.manage")}</Th>
              </tr>
            </thead>
            <tbody>
              {applications.map((application) => {
                const statusInfo = statusLabel(t, application.status);
                const deadlinePassed = application.listing.applicationDeadline < todayUtc();
                return (
                  <tr key={application.id}>
                    <Td>
                      <Link
                        href={`/${locale}/guides/${application.guideProfile.id}`}
                        className="font-medium text-petrol-800 hover:underline"
                      >
                        {application.guideProfile.displayName}
                      </Link>
                      <p className="mt-0.5 line-clamp-1 text-[0.6875rem] text-muted">
                        {application.guideProfile.headline ?? "—"}
                      </p>
                      <p className="text-[0.6875rem] text-slate-400">
                        {t("agency.applications.applied", {
                          date: formatDate(application.createdAt, locale),
                        })}
                      </p>
                    </Td>
                    <Td>
                      <Link
                        href={`/${locale}/dashboard/agency/listings/${application.listing.id}`}
                        className="text-xs text-slate-700 hover:underline"
                      >
                        {application.listing.title}
                      </Link>
                    </Td>
                    <Td>{formatMoney(application.requestedRateCents, locale)}</Td>
                    <Td>{application.availabilityConfirmed ? t("common.yes") : t("common.no")}</Td>
                    <Td>
                      <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                    </Td>
                    <Td>
                      <ApplicationActions
                        applicationId={application.id}
                        locale={locale}
                        t={t}
                        status={application.status}
                        deadlinePassed={deadlinePassed}
                        anotherAccepted={
                          acceptedListings.has(application.listingId) && application.status !== "ACCEPTED"
                        }
                      />
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </div>
      )}

      <Pagination
        page={page}
        totalPages={totalPages}
        buildHref={(target) => query({ page: target })}
        labels={{
          previous: t("pagination.previous"),
          next: t("pagination.next"),
          page: t("label.page"),
        }}
      />
    </div>
  );
}
