import Link from "next/link";
import { notFound } from "next/navigation";
import type { ListingStatus } from "@prisma/client";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { firstParam } from "@/lib/search-params";
import { formatDate, formatDateRange, todayUtc } from "@/lib/dates";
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

const PAGE_SIZE = 20;

export default async function AgencyListingsPage({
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
  const allowedStatuses = ["DRAFT", "PENDING_APPROVAL", "PUBLISHED", "PAUSED", "CLOSED", "EXPIRED"];
  const status = statusParam && allowedStatuses.includes(statusParam) ? (statusParam as ListingStatus) : undefined;
  const page = Math.max(1, Number(firstParam(sp, "page") ?? 1) || 1);

  const where = {
    agencyId: ctx.agencyId,
    deletedAt: null,
    ...(status ? { status } : {}),
  };

  const [listings, total] = await Promise.all([
    prisma.jobListing.findMany({
      where,
      include: {
        city: true,
        _count: { select: { applications: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.jobListing.count({ where }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader title={t("agency.listings.title")} description={t("agency.listings.subtitle")}>
        <ButtonLink href={`/${locale}/dashboard/agency/listings/new`}>{t("agency.listings.new")}</ButtonLink>
      </PageHeader>

      <form
        action={`/${locale}/dashboard/agency/listings`}
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-white px-4 py-3"
      >
        <div>
          <label htmlFor="status" className="mb-1 block text-xs font-semibold text-petrol-900">
            {t("agency.listings.filterStatus")}
          </label>
          <Select id="status" name="status" defaultValue={status ?? ""} className="w-48 py-2 text-sm">
            <option value="">{t("agency.listings.anyStatus")}</option>
            {allowedStatuses.map((value) => (
              <option key={value} value={value}>
                {statusLabel(t, value).label}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="outline" size="sm">
          {t("action.filters")}
        </Button>
        <p className="ml-auto text-xs text-muted">{t("agency.listings.statusHelp")}</p>
      </form>

      {listings.length === 0 ? (
        <EmptyState
          title={t("agency.listings.empty")}
          action={
            <ButtonLink href={`/${locale}/dashboard/agency/listings/new`}>{t("agency.listings.new")}</ButtonLink>
          }
        />
      ) : (
        <div className="rounded-xl border border-line bg-white">
          <Table caption={t("agency.listings.title")}>
            <thead>
              <tr>
                <Th>{t("agency.listings.form.titleField")}</Th>
                <Th>{t("agency.listings.dates")}</Th>
                <Th>{t("agency.listings.budgetPerDay")}</Th>
                <Th>{t("agency.listings.applications")}</Th>
                <Th>{t("label.status")}</Th>
                <Th>{t("label.actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {listings.map((listing) => {
                const statusInfo = statusLabel(t, listing.status);
                const expired =
                  listing.status === "PUBLISHED" &&
                  listing.publishedUntil !== null &&
                  listing.publishedUntil < todayUtc();
                const editable = ["DRAFT", "PAUSED", "PENDING_APPROVAL"].includes(listing.status);
                return (
                  <tr key={listing.id}>
                    <Td>
                      <Link
                        href={`/${locale}/dashboard/agency/listings/${listing.id}`}
                        className="font-medium text-petrol-800 hover:underline"
                      >
                        {listing.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted">{listing.city.nameEn}</p>
                    </Td>
                    <Td>
                      <span className="text-xs">
                        {formatDateRange(listing.startDate, listing.endDate, locale)}
                      </span>
                      <p className="mt-0.5 text-[0.6875rem] text-muted">
                        {t("agency.listings.applicationDeadlineShort")}:{" "}
                        {formatDate(listing.applicationDeadline, locale)}
                      </p>
                    </Td>
                    <Td>{formatMoney(listing.dailyBudgetCents, locale)}</Td>
                    <Td>{listing._count.applications}</Td>
                    <Td>
                      <Badge tone={expired ? "warning" : statusInfo.tone}>
                        {expired ? t("status.expired") : statusInfo.label}
                      </Badge>
                      {listing.publishedUntil && listing.status === "PUBLISHED" ? (
                        <p className="mt-0.5 text-[0.6875rem] text-muted">
                          {t("agency.listings.expires")}: {formatDate(listing.publishedUntil, locale)}
                        </p>
                      ) : null}
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-2 text-xs">
                        <Link
                          href={`/${locale}/dashboard/agency/listings/${listing.id}`}
                          className="font-semibold text-petrol-700 hover:underline"
                        >
                          {t("action.open")}
                        </Link>
                        {editable ? (
                          <Link
                            href={`/${locale}/dashboard/agency/listings/${listing.id}/edit`}
                            className="text-slate-600 hover:underline"
                          >
                            {t("action.edit")}
                          </Link>
                        ) : null}
                      </div>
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
        buildHref={(target) =>
          `/${locale}/dashboard/agency/listings${status ? `?status=${status}` : ""}${status ? "&" : "?"}page=${target}`
        }
        labels={{
          previous: t("pagination.previous"),
          next: t("pagination.next"),
          page: t("label.page"),
        }}
      />
    </div>
  );
}
