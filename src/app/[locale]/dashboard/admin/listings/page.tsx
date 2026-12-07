import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { ListingStatus } from "@prisma/client";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDate, formatDateRange } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { PageHeader } from "@/components/layout/site-chrome";
import { Badge, Card, CardHeader, EmptyState, Select, Table, Td, Textarea, Th } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { moderateListingAction } from "@/lib/actions/admin";
import { FilterField, FilterForm, StateBadge, firstValue } from "../_components";

export const metadata: Metadata = { title: "Listing moderation" };

function decisionOptions(status: ListingStatus): { value: string; labelKey: string }[] {
  switch (status) {
    case "DRAFT":
    case "PENDING_APPROVAL":
      return [
        { value: "APPROVE", labelKey: "admin.listings.approve" },
        { value: "CLOSE", labelKey: "admin.listings.close" },
      ];
    case "PUBLISHED":
      return [
        { value: "PAUSE", labelKey: "admin.listings.pause" },
        { value: "CLOSE", labelKey: "admin.listings.close" },
      ];
    case "PAUSED":
      return [
        { value: "APPROVE", labelKey: "admin.listings.approve" },
        { value: "CLOSE", labelKey: "admin.listings.close" },
      ];
    default:
      return [];
  }
}

export default async function AdminListingsPage({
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
  const basePath = `/${locale}/dashboard/admin/listings`;

  const listings = await prisma.jobListing.findMany({
    where: {
      deletedAt: null,
      ...(status ? { status: status as ListingStatus } : {}),
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 100,
    include: {
      agency: { select: { name: true, verificationStatus: true } },
      city: true,
      country: true,
      _count: { select: { applications: true } },
    },
  });

  const pending = listings.filter((listing) => listing.status === "PENDING_APPROVAL");

  return (
    <div>
      <PageHeader title={t("admin.listings.title")} description={t("admin.listings.subtitle")} />

      <FilterForm
        action={basePath}
        submitLabel={t("action.filters")}
        resetHref={basePath}
        resetLabel={t("action.resetFilters")}
      >
        <FilterField htmlFor="status" label={t("admin.listings.filterStatus")}>
          <Select id="status" name="status" defaultValue={status}>
            <option value="">{t("admin.common.all")}</option>
            <option value="PENDING_APPROVAL">{t("status.pendingApproval")}</option>
            <option value="PUBLISHED">{t("status.published")}</option>
            <option value="PAUSED">{t("status.paused")}</option>
            <option value="DRAFT">{t("status.draft")}</option>
            <option value="CLOSED">{t("status.closed")}</option>
            <option value="EXPIRED">{t("status.expired")}</option>
          </Select>
        </FilterField>
      </FilterForm>

      {pending.length > 0 ? (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          {pending.length} {t("admin.listings.pending")}
        </div>
      ) : null}

      {listings.length === 0 ? (
        <EmptyState title={t("admin.listings.empty")} />
      ) : (
        <div className="space-y-3">
          {listings.map((listing) => {
            const options = decisionOptions(listing.status);
            return (
              <Card key={listing.id}>
                <CardHeader
                  title={listing.title}
                  description={`${listing.agency.name} · ${listing.city.nameEn}, ${listing.country.nameEn}`}
                  action={<StateBadge t={t} status={listing.status} />}
                />
                <div className="grid gap-4 p-5 lg:grid-cols-3">
                  <div className="lg:col-span-2">
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      <dt className="text-muted">{t("admin.common.dates")}</dt>
                      <dd>{formatDateRange(listing.startDate, listing.endDate, locale)}</dd>
                      <dt className="text-muted">{t("label.dailyBudget")}</dt>
                      <dd>{formatMoney(listing.dailyBudgetCents, locale)}</dd>
                      <dt className="text-muted">{t("label.groupSize")}</dt>
                      <dd>{listing.groupSize}</dd>
                      <dt className="text-muted">{t("agency.listings.applications")}</dt>
                      <dd>{listing._count.applications}</dd>
                      <dt className="text-muted">{t("agency.listings.expires")}</dt>
                      <dd>{listing.publishedUntil ? formatDate(listing.publishedUntil, locale) : "—"}</dd>
                      <dt className="text-muted">{t("label.createdAt")}</dt>
                      <dd>{formatDate(listing.createdAt, locale)}</dd>
                    </dl>
                    <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-slate-600">{listing.description}</p>
                    {listing.requirements ? (
                      <p className="mt-2 text-xs text-muted">
                        <span className="font-medium">{t("label.requirements")}:</span> {listing.requirements}
                      </p>
                    ) : null}
                    {listing.moderationNote ? (
                      <p className="mt-2 rounded border border-line bg-sand/60 px-3 py-2 text-xs text-slate-700">
                        {t("admin.listings.moderationNote")}: {listing.moderationNote}
                      </p>
                    ) : null}
                  </div>

                  <div className="rounded-lg border border-line bg-sand/40 p-4">
                    {options.length === 0 ? (
                      <p className="text-xs text-muted">{t("admin.common.none")}</p>
                    ) : (
                      <ActionForm
                        action={moderateListingAction}
                        locale={locale}
                        submitLabel={t("action.confirm")}
                        submitVariant="secondary"
                        submitSize="sm"
                        hidden={{ listingId: listing.id }}
                      >
                        <Field label={t("admin.verification.decision")} name="decision" required>
                          <Select id="decision" name="decision" defaultValue={options[0].value}>
                            {options.map((option) => (
                              <option key={option.value} value={option.value}>
                                {t(option.labelKey as never)}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <Field label={t("admin.listings.moderationNote")} name="note">
                          <Textarea id="note" name="note" rows={2} maxLength={1000} defaultValue={listing.moderationNote ?? ""} />
                        </Field>
                      </ActionForm>
                    )}
                    <p className="mt-2 text-[0.6875rem] text-muted">
                      <Badge tone="neutral">{listing.agency.verificationStatus}</Badge>
                    </p>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card className="mt-6">
        <CardHeader title={t("admin.listings.title")} />
        <Table caption={t("admin.listings.title")}>
          <thead>
            <tr>
              <Th>{t("label.subject")}</Th>
              <Th>{t("admin.listings.agency")}</Th>
              <Th>{t("label.startDate")}</Th>
              <Th>{t("label.dailyBudget")}</Th>
              <Th>{t("label.status")}</Th>
            </tr>
          </thead>
          <tbody>
            {listings.map((listing) => (
              <tr key={listing.id}>
                <Td className="max-w-[320px] truncate font-medium">{listing.title}</Td>
                <Td>{listing.agency.name}</Td>
                <Td>{formatDate(listing.startDate, locale)}</Td>
                <Td>{formatMoney(listing.dailyBudgetCents, locale)}</Td>
                <Td>
                  <StateBadge t={t} status={listing.status} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
