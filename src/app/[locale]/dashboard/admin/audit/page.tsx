import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/layout/site-chrome";
import { ButtonLink, Card, EmptyState, Input, Table, Td, Th } from "@/components/ui/primitives";
import { AdminPagination, FilterField, FilterForm, firstValue, pageNumber } from "../_components";

export const metadata: Metadata = { title: "Audit log" };

const PAGE_SIZE = 30;

export default async function AdminAuditPage({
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

  const action = firstValue(sp.action).trim();
  const entity = firstValue(sp.entity).trim();
  const actor = firstValue(sp.actor).trim();
  const page = pageNumber(sp.page);
  const basePath = `/${locale}/dashboard/admin/audit`;

  const where: Prisma.AuditLogWhereInput = {
    ...(action ? { action: { contains: action, mode: "insensitive" as const } } : {}),
    ...(entity ? { entityType: { contains: entity, mode: "insensitive" as const } } : {}),
    ...(actor
      ? {
          actor: {
            OR: [
              { email: { contains: actor, mode: "insensitive" as const } },
              { id: actor },
              { firstName: { contains: actor, mode: "insensitive" as const } },
              { lastName: { contains: actor, mode: "insensitive" as const } },
            ],
          },
        }
      : {}),
  };

  const [total, entries] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { actor: { select: { firstName: true, lastName: true, email: true } } },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <PageHeader title={t("admin.audit.title")} description={t("admin.audit.subtitle")}>
        <ButtonLink href="/api/admin/export?type=audit" variant="outline" size="sm">
          {t("action.exportCsv")}
        </ButtonLink>
      </PageHeader>

      <FilterForm
        action={basePath}
        submitLabel={t("action.search")}
        resetHref={basePath}
        resetLabel={t("action.resetFilters")}
      >
        <FilterField htmlFor="action" label={t("admin.audit.filterAction")}>
          <Input id="action" name="action" defaultValue={action} placeholder="admin.user.suspend" />
        </FilterField>
        <FilterField htmlFor="entity" label={t("admin.audit.filterEntity")}>
          <Input id="entity" name="entity" defaultValue={entity} placeholder="User" />
        </FilterField>
        <FilterField htmlFor="actor" label={t("admin.audit.filterActor")}>
          <Input id="actor" name="actor" defaultValue={actor} placeholder="admin@demo.guidehub.fi" />
        </FilterField>
      </FilterForm>

      <p className="mb-3 text-xs text-muted">
        {t("admin.common.total")}: {total}
      </p>

      {entries.length === 0 ? (
        <EmptyState title={t("admin.audit.empty")} />
      ) : (
        <Card>
          <Table caption={t("admin.audit.title")}>
            <thead>
              <tr>
                <Th>{t("admin.audit.time")}</Th>
                <Th>{t("admin.audit.actor")}</Th>
                <Th>{t("admin.audit.action")}</Th>
                <Th>{t("admin.audit.entity")}</Th>
                <Th>{t("admin.audit.metadata")}</Th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <Td className="whitespace-nowrap text-xs">{formatDateTime(entry.createdAt, locale)}</Td>
                  <Td className="text-xs">
                    {entry.actor ? (
                      <>
                        {entry.actor.firstName} {entry.actor.lastName}
                        <span className="block text-muted">{entry.actor.email}</span>
                      </>
                    ) : (
                      "system"
                    )}
                  </Td>
                  <Td className="font-medium">{entry.action}</Td>
                  <Td className="text-xs">
                    {entry.entityType}
                    {entry.entityId ? <span className="block text-muted">{entry.entityId.slice(0, 12)}</span> : null}
                  </Td>
                  <Td className="max-w-[260px] text-xs text-muted">
                    {entry.metadata ? (
                      <code className="block break-all">{JSON.stringify(entry.metadata).slice(0, 220)}</code>
                    ) : (
                      "—"
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      <div className="mt-4">
        <AdminPagination path={basePath} searchParams={sp} page={page} totalPages={totalPages} t={t} />
      </div>
    </div>
  );
}
