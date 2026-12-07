import { notFound } from "next/navigation";
import type { AgencyMemberRole } from "@prisma/client";
import { getTranslator, isLocale, type Dict } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import {
  addTeamMemberAction,
  removeTeamMemberAction,
  updateTeamRoleAction,
} from "@/lib/actions/agency";
import { PageHeader } from "@/components/layout/site-chrome";
import {
  Alert,
  Badge,
  Card,
  CardHeader,
  Input,
  Select,
  Table,
  Td,
  Th,
} from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";

const ROLE_LABEL_KEYS: Record<AgencyMemberRole, keyof Dict> = {
  OWNER: "agency.team.roles.owner",
  ADMIN: "agency.team.roles.admin",
  OPERATIONS: "agency.team.roles.operations",
  BOOKING: "agency.team.roles.booking",
  STAFF: "agency.team.roles.staff",
};

const EDITABLE_ROLES: AgencyMemberRole[] = ["ADMIN", "OPERATIONS", "BOOKING", "STAFF"];

export default async function AgencyTeamPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const ctx = await requireAgency(locale);

  const [agency, members] = await Promise.all([
    prisma.agency.findUnique({ where: { id: ctx.agencyId }, select: { ownerUserId: true } }),
    prisma.agencyMember.findMany({
      where: { agencyId: ctx.agencyId },
      include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  if (!agency) notFound();

  const isOwner = ctx.role === "OWNER";

  return (
    <div className="space-y-6">
      <PageHeader title={t("agency.team.title")} description={t("agency.team.subtitle")} />

      {!isOwner ? <Alert tone="info">{t("agency.team.roleHelp")}</Alert> : null}

      <Card>
        <CardHeader title={t("label.members")} description={t("agency.team.roleHelp")} />
        <Table caption={t("agency.team.title")}>
          <thead>
            <tr>
              <Th>{t("label.fullName")}</Th>
              <Th>{t("label.email")}</Th>
              <Th>{t("agency.team.role")}</Th>
              <Th>{t("label.createdAt")}</Th>
              {isOwner ? <Th>{t("label.actions")}</Th> : null}
            </tr>
          </thead>
          <tbody>
            {members.map((member) => {
              const isAgencyOwner = member.userId === agency.ownerUserId;
              return (
                <tr key={member.id}>
                  <Td>
                    <span className="font-medium text-petrol-900">
                      {member.user.firstName} {member.user.lastName}
                    </span>
                    {member.userId === ctx.user.id ? (
                      <span className="ml-2 text-xs text-muted">({t("agency.team.you")})</span>
                    ) : null}
                  </Td>
                  <Td>
                    <span className="text-xs text-muted">{member.user.email}</span>
                  </Td>
                  <Td>
                    {isAgencyOwner ? (
                      <Badge tone="petrol">{t(ROLE_LABEL_KEYS[member.role])}</Badge>
                    ) : isOwner ? (
                      <ActionForm
                        action={updateTeamRoleAction}
                        locale={locale}
                        submitLabel={t("action.update")}
                        submitSize="sm"
                        submitVariant="secondary"
                        hidden={{ memberId: member.id }}
                        className="w-44 space-y-2"
                      >
                        <label
                          htmlFor={`role-${member.id}`}
                          className="block text-xs font-medium text-muted"
                        >
                          {t("agency.team.changeRole")}
                        </label>
                        <Select
                          id={`role-${member.id}`}
                          name="role"
                          defaultValue={member.role}
                          className="py-1.5 text-xs"
                        >
                          {EDITABLE_ROLES.map((role) => (
                            <option key={role} value={role}>
                              {t(ROLE_LABEL_KEYS[role])}
                            </option>
                          ))}
                        </Select>
                      </ActionForm>
                    ) : (
                      <span className="text-sm">{t(ROLE_LABEL_KEYS[member.role])}</span>
                    )}
                  </Td>
                  <Td>
                    <span className="text-xs text-muted">{formatDate(member.createdAt, locale)}</span>
                  </Td>
                  {isOwner ? (
                    <Td>
                      {isAgencyOwner ? (
                        <span className="text-[0.6875rem] text-muted">{t("agency.team.ownerProtected")}</span>
                      ) : (
                        <ActionForm
                          action={removeTeamMemberAction}
                          locale={locale}
                          submitLabel={t("agency.team.remove")}
                          submitVariant="danger"
                          submitSize="sm"
                          hidden={{ memberId: member.id }}
                          className="space-y-0"
                        >
                          <input type="hidden" name="confirm" value="1" />
                        </ActionForm>
                      )}
                    </Td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>

      {isOwner ? (
        <Card>
          <CardHeader title={t("agency.team.invite")} description={t("agency.team.inviteHelp")} />
          <div className="px-5 py-4">
            <ActionForm
              action={addTeamMemberAction}
              locale={locale}
              submitLabel={t("agency.team.add")}
              submitVariant="secondary"
              className="max-w-xl"
            >
              <Field label={t("agency.team.email")} name="email" required>
                <Input id="email" name="email" type="email" required autoComplete="email" />
              </Field>
              <Field label={t("agency.team.role")} name="role" required>
                <Select id="role" name="role" defaultValue="OPERATIONS">
                  {EDITABLE_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {t(ROLE_LABEL_KEYS[role])}
                    </option>
                  ))}
                </Select>
              </Field>
            </ActionForm>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
