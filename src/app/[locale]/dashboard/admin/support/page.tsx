import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, Card, EmptyState, Select, Table, Td, Textarea, Th } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { replySupportAction } from "@/lib/actions/admin";
import { StateBadge } from "../_components";

export const metadata: Metadata = { title: "Support tickets" };

export default async function AdminSupportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const tickets = await prisma.supportTicket.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 100 });

  return (
    <div>
      <PageHeader title={t("admin.support.title")} description={t("admin.support.subtitle")} />

      <Alert tone="info">{t("admin.payments.manualNote")}</Alert>

      {tickets.length === 0 ? (
        <div className="mt-4">
          <EmptyState title={t("admin.support.empty")} />
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {tickets.map((ticket) => (
            <Card key={ticket.id}>
              <div className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-petrol-900">{ticket.subject}</p>
                    <p className="text-xs text-muted">
                      {ticket.name} · {ticket.email} · {formatDateTime(ticket.createdAt, locale)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={ticket.priority === "high" ? "danger" : "neutral"}>{ticket.priority}</Badge>
                    <StateBadge t={t} status={ticket.status} />
                  </div>
                </div>

                <p className="mt-3 whitespace-pre-line rounded-lg border border-line bg-sand/50 p-3 text-sm text-slate-700">
                  {ticket.message}
                </p>

                {ticket.adminReply ? (
                  <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                    {ticket.adminReply}
                  </p>
                ) : null}

                <div className="mt-4 rounded-lg border border-line bg-sand/40 p-4">
                  <ActionForm
                    action={replySupportAction}
                    locale={locale}
                    submitLabel={t("admin.support.reply")}
                    submitVariant="secondary"
                    submitSize="sm"
                    hidden={{ ticketId: ticket.id }}
                  >
                    <Field label={t("admin.support.reply")} name="reply" hint={t("admin.support.replyPlaceholder")}>
                      <Textarea id="reply" name="reply" rows={3} maxLength={3000} defaultValue={ticket.adminReply ?? ""} />
                    </Field>
                    <Field label={t("admin.support.status")} name="decision">
                      <Select id="decision" name="decision" defaultValue="REPLY">
                        <option value="REPLY">{t("admin.support.reply")}</option>
                        <option value="CLOSE">{t("admin.support.close")}</option>
                      </Select>
                    </Field>
                  </ActionForm>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card className="mt-6">
        <Table caption={t("admin.support.title")}>
          <thead>
            <tr>
              <Th>{t("label.subject")}</Th>
              <Th>{t("label.email")}</Th>
              <Th>{t("admin.support.status")}</Th>
              <Th>{t("label.date")}</Th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((ticket) => (
              <tr key={ticket.id}>
                <Td className="font-medium">{ticket.subject}</Td>
                <Td>{ticket.email}</Td>
                <Td>
                  <StateBadge t={t} status={ticket.status} />
                </Td>
                <Td>{formatDateTime(ticket.createdAt, locale)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
