import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, Card, CardHeader, EmptyState, Table, Td, Th } from "@/components/ui/primitives";
import { StateBadge } from "../_components";

export const metadata: Metadata = { title: "Payment events" };

export default async function AdminPaymentsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const [payments, events, invoiceCount] = await Promise.all([
    prisma.payment.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        subscription: { select: { id: true, user: { select: { email: true } }, plan: { select: { nameEn: true } } } },
      },
    }),
    prisma.subscriptionEvent.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.invoice.count(),
  ]);

  return (
    <div>
      <PageHeader title={t("admin.payments.title")} description={t("admin.payments.subtitle")} />

      <Alert tone="warning">{t("admin.payments.demoNote")}</Alert>
      <div className="mt-3">
        <Alert tone="info">{t("admin.payments.manualNote")}</Alert>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-muted">{t("admin.payments.processed")}</p>
          <p className="mt-1 text-2xl font-semibold text-petrol-900">
            {payments.filter((payment) => payment.status === "SUCCEEDED").length}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-muted">{t("admin.payments.failed")}</p>
          <p className="mt-1 text-2xl font-semibold text-petrol-900">
            {payments.filter((payment) => payment.status === "FAILED").length}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-muted">{t("admin.subscriptions.invoices")}</p>
          <p className="mt-1 text-2xl font-semibold text-petrol-900">{invoiceCount}</p>
        </div>
      </div>

      <Card className="mt-4">
        <CardHeader title={t("admin.payments.title")} />
        {payments.length === 0 ? (
          <div className="p-5">
            <EmptyState title={t("admin.payments.none")} />
          </div>
        ) : (
          <Table caption={t("admin.payments.title")}>
            <thead>
              <tr>
                <Th>{t("admin.payments.type")}</Th>
                <Th>{t("admin.subscriptions.account")}</Th>
                <Th>{t("admin.payments.amount")}</Th>
                <Th>{t("admin.payments.provider")}</Th>
                <Th>{t("admin.payments.eventId")}</Th>
                <Th>{t("label.status")}</Th>
                <Th>{t("admin.payments.recordedAt")}</Th>
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id}>
                  <Td>{payment.type}</Td>
                  <Td>{payment.subscription?.user.email ?? payment.agencyId ?? "—"}</Td>
                  <Td>{formatMoney(payment.amountCents, locale)}</Td>
                  <Td>
                    {payment.provider === "manual" ? (
                      <Badge tone="neutral">{t("admin.payments.manualProvider")}</Badge>
                    ) : (
                      payment.provider
                    )}
                  </Td>
                  <Td className="text-xs">{payment.providerRef ?? "—"}</Td>
                  <Td>
                    <StateBadge t={t} status={payment.status} />
                  </Td>
                  <Td className="text-xs text-muted">{formatDateTime(payment.createdAt, locale)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card className="mt-4">
        <CardHeader title={t("admin.payments.subtitle")} />
        {events.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted">{t("admin.payments.empty")}</p>
        ) : (
          <ul className="divide-y divide-line">
            {events.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                <div>
                  <p className="text-sm text-ink">{event.type}</p>
                  <p className="text-xs text-muted">
                    {event.provider}
                    {event.providerEventId ? ` · ${event.providerEventId}` : ""}
                  </p>
                </div>
                <span className="text-xs text-muted">{formatDateTime(event.createdAt, locale)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
