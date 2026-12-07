import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { Prisma, Role, AccountStatus } from "@prisma/client";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { PageHeader } from "@/components/layout/site-chrome";
import { Badge, ButtonLink, Card, EmptyState, Input, Select, Table, Td, Th } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/form";
import { deleteUserAction, setUserStatusAction } from "@/lib/actions/admin";
import { AdminPagination, FilterField, FilterForm, StateBadge, firstValue, pageNumber } from "../_components";

export const metadata: Metadata = { title: "Users" };

const PAGE_SIZE = 20;

export default async function AdminUsersPage({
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

  const q = firstValue(sp.q).trim();
  const role = firstValue(sp.role);
  const status = firstValue(sp.status);
  const verified = firstValue(sp.verified) === "1";
  const page = pageNumber(sp.page);

  const where: Prisma.UserWhereInput = {
    deletedAt: null,
    ...(q
      ? {
          OR: [
            { email: { contains: q, mode: "insensitive" as const } },
            { firstName: { contains: q, mode: "insensitive" as const } },
            { lastName: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
    ...(role === "GUIDE" || role === "AGENCY" || role === "ADMIN" ? { role: role as Role } : {}),
    ...(status === "ACTIVE" || status === "SUSPENDED" ? { status: status as AccountStatus } : {}),
    ...(verified ? { emailVerifiedAt: { not: null } } : {}),
  };

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        guideProfile: { select: { id: true, displayName: true, verificationStatus: true } },
        agencyMemberships: { include: { agency: { select: { id: true, name: true } } } },
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const basePath = `/${locale}/dashboard/admin/users`;

  return (
    <div>
      <PageHeader title={t("admin.users.title")} description={t("admin.users.subtitle")}>
        <ButtonLink href="/api/admin/export?type=users" variant="outline" size="sm">
          {t("admin.users.exportCsv")}
        </ButtonLink>
      </PageHeader>

      <FilterForm
        action={basePath}
        submitLabel={t("action.search")}
        resetHref={basePath}
        resetLabel={t("action.resetFilters")}
      >
        <FilterField htmlFor="q" label={t("admin.users.search")}>
          <Input id="q" name="q" defaultValue={q} placeholder={t("admin.users.searchPlaceholder")} />
        </FilterField>
        <FilterField htmlFor="role" label={t("admin.users.filterRole")}>
          <Select id="role" name="role" defaultValue={role}>
            <option value="">{t("admin.common.all")}</option>
            <option value="GUIDE">{t("label.guide")}</option>
            <option value="AGENCY">{t("label.agency")}</option>
            <option value="ADMIN">{t("label.administrator")}</option>
          </Select>
        </FilterField>
        <FilterField htmlFor="status" label={t("admin.users.filterStatus")}>
          <Select id="status" name="status" defaultValue={status}>
            <option value="">{t("admin.common.all")}</option>
            <option value="ACTIVE">{t("status.active")}</option>
            <option value="SUSPENDED">{t("status.suspended")}</option>
          </Select>
        </FilterField>
        <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
          <input type="checkbox" name="verified" value="1" defaultChecked={verified} className="h-4 w-4 accent-petrol-700" />
          {t("admin.users.verified")}
        </label>
      </FilterForm>

      <p className="mb-3 text-xs text-muted">{t("label.showing", { from: users.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1, to: (page - 1) * PAGE_SIZE + users.length, total })}</p>

      {users.length === 0 ? (
        <EmptyState title={t("admin.users.noUsers")} />
      ) : (
        <Card>
          <Table caption={t("admin.users.title")}>
            <thead>
              <tr>
                <Th>{t("label.fullName")}</Th>
                <Th>{t("admin.users.role")}</Th>
                <Th>{t("label.status")}</Th>
                <Th>{t("admin.users.verified")}</Th>
                <Th>{t("admin.users.lastLogin")}</Th>
                <Th>{t("admin.common.actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <Td>
                    <Link href={`/${locale}/dashboard/admin/users/${user.id}`} className="font-medium text-petrol-800 hover:underline">
                      {user.firstName} {user.lastName}
                    </Link>
                    <span className="block text-xs text-muted">{user.email}</span>
                    {user.guideProfile ? (
                      <span className="mt-1 block text-xs text-muted">
                        {t("admin.users.guideProfile")}: {user.guideProfile.displayName}
                      </span>
                    ) : null}
                    {user.agencyMemberships.map((membership) => (
                      <span key={membership.id} className="mt-1 block text-xs text-muted">
                        {t("admin.users.agency")}: {membership.agency.name}
                      </span>
                    ))}
                  </Td>
                  <Td>{t(`label.${user.role.toLowerCase()}` as never)}</Td>
                  <Td>
                    <StateBadge t={t} status={user.status} />
                  </Td>
                  <Td>
                    {user.emailVerifiedAt ? <Badge tone="success">{t("common.yes")}</Badge> : <Badge tone="neutral">{t("common.no")}</Badge>}
                  </Td>
                  <Td className="text-xs text-muted">{user.lastLoginAt ? formatDate(user.lastLoginAt, locale) : "—"}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-2">
                      <ActionForm
                        action={setUserStatusAction}
                        locale={locale}
                        submitLabel={user.status === "SUSPENDED" ? t("admin.users.reactivate") : t("admin.users.suspend")}
                        submitVariant={user.status === "SUSPENDED" ? "secondary" : "danger"}
                        submitSize="sm"
                        hidden={{
                          userId: user.id,
                          decision: user.status === "SUSPENDED" ? "REACTIVATE" : "SUSPEND",
                        }}
                        className="space-y-0"
                      >
                        <span className="sr-only">{t("admin.users.suspend")}</span>
                      </ActionForm>
                    </div>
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

      {users.some((user) => user.role !== "ADMIN") ? (
        <div className="mt-6 rounded-xl border border-line bg-white p-5">
          <h2 className="text-sm font-semibold text-petrol-900">{t("admin.users.delete")}</h2>
          <p className="mt-1 text-xs text-muted">{t("admin.users.deleteConfirm")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {users
              .filter((user) => user.role !== "ADMIN")
              .slice(0, 6)
              .map((user) => (
                <ActionForm
                  key={user.id}
                  action={deleteUserAction}
                  locale={locale}
                  submitLabel={`${t("action.delete")} · ${user.firstName} ${user.lastName}`}
                  submitVariant="danger"
                  submitSize="sm"
                  hidden={{ userId: user.id }}
                  className="space-y-0"
                >
                  <span className="sr-only">{t("admin.users.delete")}</span>
                </ActionForm>
              ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
