import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { AgencyVerificationStatus } from "@prisma/client";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { PageHeader } from "@/components/layout/site-chrome";
import { Badge, Card, CardHeader, EmptyState, Select, Table, Td, Textarea, Th } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { reviewAgencyAction } from "@/lib/actions/admin";
import { AGENCY_TYPE_KEYS } from "@/lib/status";
import { FilterField, FilterForm, StateBadge, firstValue } from "../_components";

export const metadata: Metadata = { title: "Agency verification" };

export default async function AdminAgenciesPage({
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
  const basePath = `/${locale}/dashboard/admin/agencies`;

  const agencies = await prisma.agency.findMany({
    where: {
      deletedAt: null,
      ...(status
        ? { verificationStatus: status as AgencyVerificationStatus }
        : {}),
    },
    orderBy: [{ verificationStatus: "asc" }, { createdAt: "desc" }],
    take: 100,
    include: {
      country: true,
      city: true,
      owner: { select: { firstName: true, lastName: true, email: true } },
      destinations: { include: { city: true } },
      verifications: { orderBy: { createdAt: "desc" }, take: 2 },
      _count: { select: { listings: true, assignments: true, members: true } },
    },
  });

  return (
    <div>
      <PageHeader title={t("admin.agencies.title")} description={t("admin.agencies.subtitle")} />

      <FilterForm
        action={basePath}
        submitLabel={t("action.filters")}
        resetHref={basePath}
        resetLabel={t("action.resetFilters")}
      >
        <FilterField htmlFor="status" label={t("admin.agencies.filterStatus")}>
          <Select id="status" name="status" defaultValue={status}>
            <option value="">{t("admin.agencies.allAgencies")}</option>
            <option value="PENDING">{t("status.pendingReview")}</option>
            <option value="VERIFIED">{t("label.verified")}</option>
            <option value="REJECTED">{t("label.rejected")}</option>
            <option value="SUSPENDED">{t("status.suspended")}</option>
            <option value="UNVERIFIED">{t("label.unverified")}</option>
          </Select>
        </FilterField>
      </FilterForm>

      {agencies.length === 0 ? (
        <EmptyState title={t("admin.agencies.empty")} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {agencies.map((agency) => (
            <Card key={agency.id}>
              <CardHeader
                title={agency.name}
                description={`${agency.city?.nameEn ?? "—"}, ${agency.country.nameEn}`}
                action={<StateBadge t={t} status={agency.verificationStatus} />}
              />
              <div className="p-5">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted">{t("admin.agencies.registration")}</dt>
                  <dd>{agency.registrationNumber ?? "—"}</dd>
                  <dt className="text-muted">{t("label.type")}</dt>
                  <dd>{t(AGENCY_TYPE_KEYS[agency.agencyType] ?? "admin.common.none")}</dd>
                  <dt className="text-muted">{t("label.email")}</dt>
                  <dd className="break-all">{agency.email}</dd>
                  <dt className="text-muted">{t("admin.agencies.website")}</dt>
                  <dd className="break-all">
                    {agency.website ? (
                      <a href={agency.website} target="_blank" rel="noreferrer" className="text-petrol-700 underline">
                        {agency.website}
                      </a>
                    ) : (
                      "—"
                    )}
                  </dd>
                  <dt className="text-muted">{t("agency.company.destinations")}</dt>
                  <dd>{agency.destinations.map((destination) => destination.city.nameEn).join(", ") || "—"}</dd>
                  <dt className="text-muted">{t("agency.company.markets")}</dt>
                  <dd>{agency.customerMarkets.join(", ") || "—"}</dd>
                  <dt className="text-muted">{t("agency.nav.team")}</dt>
                  <dd>
                    {agency._count.members} · {t("agency.nav.listings")}: {agency._count.listings}
                  </dd>
                  <dt className="text-muted">{t("admin.users.registered")}</dt>
                  <dd>{formatDate(agency.createdAt, locale)}</dd>
                </dl>

                {agency.description ? (
                  <p className="mt-3 rounded-lg border border-line bg-sand/50 p-3 text-xs leading-relaxed text-slate-700">
                    {agency.description}
                  </p>
                ) : null}

                {agency.verifications.length > 0 ? (
                  <ul className="mt-3 space-y-1">
                    {agency.verifications.map((verification) => (
                      <li key={verification.id} className="flex items-center gap-2 text-xs text-muted">
                        <StateBadge t={t} status={verification.status} />
                        {formatDate(verification.createdAt, locale)}
                        {verification.notes ? <span>· {verification.notes}</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="mt-4 rounded-lg border border-line bg-sand/40 p-4">
                  <ActionForm
                    action={reviewAgencyAction}
                    locale={locale}
                    submitLabel={t("action.confirm")}
                    submitVariant="secondary"
                    submitSize="sm"
                    hidden={{ agencyId: agency.id }}
                  >
                    <Field label={t("admin.verification.decision")} name="decision" required>
                      <Select id="decision" name="decision" defaultValue={agency.verificationStatus === "VERIFIED" ? "SUSPEND" : "VERIFY"}>
                        <option value="VERIFY">{t("admin.agencies.verify")}</option>
                        <option value="REJECT">{t("admin.agencies.reject")}</option>
                        <option value="SUSPEND">{t("admin.agencies.suspend")}</option>
                      </Select>
                    </Field>
                    <Field label={t("admin.agencies.notes")} name="notes" hint={t("admin.verification.requiresNote")}>
                      <Textarea id="notes" name="notes" rows={2} maxLength={1000} />
                    </Field>
                  </ActionForm>
                </div>

                <p className="mt-3 text-xs text-muted">
                  {t("admin.agencies.registration")}: {agency.registrationNumber ?? "—"} · {agency.owner.email}
                  {agency.demoData ? (
                    <span className="ml-2">
                      <Badge tone="neutral">{t("common.demo")}</Badge>
                    </span>
                  ) : null}
                </p>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="mt-6">
        <Card>
          <CardHeader title={t("admin.agencies.allAgencies")} />
          <Table caption={t("admin.agencies.allAgencies")}>
            <thead>
              <tr>
                <Th>{t("admin.agencies.company")}</Th>
                <Th>{t("label.country")}</Th>
                <Th>{t("admin.agencies.registration")}</Th>
                <Th>{t("label.status")}</Th>
                <Th>{t("admin.users.registered")}</Th>
              </tr>
            </thead>
            <tbody>
              {agencies.map((agency) => (
                <tr key={agency.id}>
                  <Td className="font-medium">{agency.name}</Td>
                  <Td>{agency.country.nameEn}</Td>
                  <Td>{agency.registrationNumber ?? "—"}</Td>
                  <Td>
                    <StateBadge t={t} status={agency.verificationStatus} />
                  </Td>
                  <Td>{formatDate(agency.createdAt, locale)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
