import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { PageHeader } from "@/components/layout/site-chrome";
import { Badge, Card, EmptyState, Table, Td, Th } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/form";
import { moderateMessageAction } from "@/lib/actions/admin";

export const metadata: Metadata = { title: "Message reports" };

export default async function AdminMessagesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const flagged = await prisma.message.findMany({
    where: { OR: [{ flagged: true }, { hiddenByAdmin: true }] },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      sender: { select: { firstName: true, lastName: true, email: true } },
      conversation: {
        select: {
          id: true,
          agency: { select: { name: true } },
          guideProfile: { select: { displayName: true } },
        },
      },
    },
  });

  const recentHidden = await prisma.message.count({ where: { hiddenByAdmin: true } });

  return (
    <div>
      <PageHeader title={t("admin.messages.title")} description={t("admin.messages.subtitle")} />

      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-muted">{t("admin.messages.flag")}</p>
          <p className="mt-1 text-2xl font-semibold text-petrol-900">{flagged.length}</p>
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-muted">{t("admin.messages.hidden")}</p>
          <p className="mt-1 text-2xl font-semibold text-petrol-900">{recentHidden}</p>
        </div>
      </div>

      {flagged.length === 0 ? (
        <EmptyState title={t("admin.messages.empty")} />
      ) : (
        <div className="space-y-3">
          {flagged.map((message) => (
            <Card key={message.id}>
              <div className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-petrol-900">
                      {message.conversation.agency.name} · {message.conversation.guideProfile.displayName}
                    </p>
                    <p className="text-xs text-muted">
                      {t("admin.messages.sender")}: {message.sender.firstName} {message.sender.lastName} ·{" "}
                      {formatDateTime(message.createdAt, locale)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {message.flagged ? <Badge tone="warning">{t("admin.messages.flag")}</Badge> : null}
                    {message.hiddenByAdmin ? <Badge tone="danger">{t("admin.messages.hidden")}</Badge> : null}
                  </div>
                </div>

                <p className="mt-3 whitespace-pre-line rounded-lg border border-line bg-sand/50 p-3 text-sm text-slate-700">
                  {message.hiddenByAdmin ? "—" : message.body}
                </p>

                <div className="mt-4 flex gap-2">
                  <ActionForm
                    action={moderateMessageAction}
                    locale={locale}
                    submitLabel={message.hiddenByAdmin ? t("admin.messages.unflag") : t("admin.messages.hide")}
                    submitVariant={message.hiddenByAdmin ? "secondary" : "danger"}
                    submitSize="sm"
                    hidden={{ messageId: message.id, decision: message.hiddenByAdmin ? "UNHIDE" : "HIDE" }}
                    className="space-y-0"
                  >
                    <span className="sr-only">{t("admin.messages.hide")}</span>
                  </ActionForm>
                  <ActionForm
                    action={moderateMessageAction}
                    locale={locale}
                    submitLabel={message.flagged ? t("admin.messages.unflag") : t("admin.messages.flag")}
                    submitVariant="secondary"
                    submitSize="sm"
                    hidden={{ messageId: message.id, decision: message.flagged ? "UNFLAG" : "FLAG" }}
                    className="space-y-0"
                  >
                    <span className="sr-only">{t("admin.messages.flag")}</span>
                  </ActionForm>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card className="mt-6">
        <Table caption={t("admin.messages.title")}>
          <thead>
            <tr>
              <Th>{t("admin.messages.conversation")}</Th>
              <Th>{t("admin.messages.sender")}</Th>
              <Th>{t("label.status")}</Th>
              <Th>{t("label.date")}</Th>
            </tr>
          </thead>
          <tbody>
            {flagged.map((message) => (
              <tr key={message.id}>
                <Td>
                  {message.conversation.agency.name} · {message.conversation.guideProfile.displayName}
                </Td>
                <Td>
                  {message.sender.firstName} {message.sender.lastName}
                </Td>
                <Td>{message.hiddenByAdmin ? t("admin.messages.hidden") : t("admin.messages.flag")}</Td>
                <Td>{formatDateTime(message.createdAt, locale)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
