import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { getAgencyBilling } from "@/lib/queries/billing";
import { startOfBillingMonth } from "@/lib/domain/entitlements";
import { formatBasisPoints } from "@/lib/domain/commission";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { statusLabel } from "@/lib/status";
import { cancelSubscriptionAction, startPlanChangeAction } from "@/lib/actions/agency";
import { PageHeader } from "@/components/layout/site-chrome";
import {
  Alert,
  Badge,
  ButtonLink,
  Card,
  CardHeader,
  DefinitionList,
  EmptyState,
  Table,
  Td,
  Th,
} from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/form";

export default async function AgencySubscriptionPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const ctx = await requireAgency(locale);

  const subscription = await prisma.subscription.findFirst({
    where: { agencyId: ctx.agencyId, status: { in: ["ACTIVE", "TRIALING", "PAST_DUE"] } },
    include: { plan: true },
    orderBy: { createdAt: "desc" },
  });
  const billing = await getAgencyBilling(ctx.agencyId, subscription?.userId ?? ctx.user.id);

  const members = await prisma.agencyMember.findMany({
    where: { agencyId: ctx.agencyId },
    select: { userId: true },
  });
  const memberIds = members.map((member) => member.userId);

  const [plans, messagesThisMonth, searchesThisMonth] = await Promise.all([
    prisma.subscriptionPlan.findMany({
      where: { audience: "AGENCY", isActive: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.message.count({
      where: {
        conversation: { agencyId: ctx.agencyId },
        senderId: { in: memberIds },
        createdAt: { gte: startOfBillingMonth() },
      },
    }),
    prisma.analyticsEvent.count({
      where: {
        type: "agency.guide_search",
        userId: { in: memberIds },
        createdAt: { gte: startOfBillingMonth() },
      },
    }),
  ]);

  const plan = billing.plan;
  const entitlements = billing.entitlements;
  const isOwner = ctx.role === "OWNER";
  const planName = plan ? (locale === "tr" ? plan.nameTr : plan.nameEn) : t("label.none");

  return (
    <div className="space-y-6">
      <PageHeader title={t("agency.subscription.title")} description={t("agency.subscription.subtitle")} />

      {!env.billingEnabled ? (
        <Alert tone="warning" title={t("agency.subscription.billingNotConfigured")}>
          {t("pricing.vatNote")}
        </Alert>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title={t("agency.subscription.currentPlan")}
            action={
              subscription ? (
                <Badge tone={statusLabel(t, subscription.status).tone}>
                  {statusLabel(t, subscription.status).label}
                </Badge>
              ) : null
            }
          />
          <div className="space-y-4 px-5 py-4">
            <p className="text-xl font-semibold text-petrol-900">{planName}</p>
            {subscription?.cancelAtPeriodEnd ? (
              <Alert tone="info">{t("agency.subscription.cancelled")}</Alert>
            ) : null}

            <DefinitionList
              items={[
                {
                  label: t("agency.subscription.planPrice"),
                  value: plan ? formatMoney(plan.priceMonthlyCents, locale) : "—",
                },
                {
                  label: t("agency.subscription.commissionRate"),
                  value: entitlements?.commissionRateBp !== null && entitlements?.commissionRateBp !== undefined
                    ? formatBasisPoints(entitlements.commissionRateBp)
                    : "—",
                },
                {
                  label: t("agency.subscription.nextRenewal"),
                  value: subscription ? formatDate(subscription.currentPeriodEnd, locale) : "—",
                },
                {
                  label: t("agency.analytics.searches"),
                  value: searchesThisMonth,
                },
                {
                  label: t("agency.subscription.messagingUsed"),
                  value:
                    entitlements?.messagingLimit === null
                      ? `${messagesThisMonth} · ${t("agency.subscription.unlimited")}`
                      : `${messagesThisMonth} / ${entitlements?.messagingLimit}`,
                },
              ]}
            />

            <p className="rounded-lg border border-line bg-sand/60 px-4 py-3 text-xs leading-relaxed text-muted">
              {t("agency.subscription.commissionNote")}
            </p>

            {isOwner ? (
              <div className="flex flex-wrap items-center gap-4">
                {subscription && !subscription.cancelAtPeriodEnd ? (
                  <ActionForm
                    action={cancelSubscriptionAction}
                    locale={locale}
                    submitLabel={t("agency.subscription.cancel")}
                    submitVariant="secondary"
                    submitSize="sm"
                    className="space-y-3"
                  >
                    <p className="text-xs text-muted">{t("agency.subscription.cancelConfirm")}</p>
                  </ActionForm>
                ) : null}
                {!env.billingEnabled ? (
                  <ButtonLink href={`/${locale}/contact`} variant="outline" size="sm">
                    {t("agency.subscription.contactSupport")}
                  </ButtonLink>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-muted">{t("agency.settings.onlyOwner")}</p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title={t("agency.subscription.planFeatures")} />
          <ul className="space-y-2 px-5 py-4 text-sm text-slate-700">
            {Array.isArray(plan?.features)
              ? (plan?.features as string[]).map((feature) => (
                  <li key={feature} className="flex gap-2">
                    <span aria-hidden="true" className="text-emerald-600">
                      ✓
                    </span>
                    {feature}
                  </li>
                ))
              : null}
            {plan?.commissionRateBp !== null && plan?.commissionRateBp !== undefined ? (
              <li className="flex gap-2">
                <span aria-hidden="true" className="text-emerald-600">
                  ✓
                </span>
                {t("agency.subscription.commissionRate")}: {formatBasisPoints(plan.commissionRateBp)}
              </li>
            ) : null}
          </ul>
        </Card>
      </div>

      <Card>
        <CardHeader title={t("agency.subscription.change")} />
        <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
          {plans.map((option) => {
            const isCurrent = option.id === plan?.id;
            return (
              <div key={option.id} className="rounded-xl border border-line p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-petrol-900">
                    {locale === "tr" ? option.nameTr : option.nameEn}
                  </h3>
                  {isCurrent ? <Badge tone="petrol">{t("pricing.current")}</Badge> : null}
                </div>
                <p className="mt-1 text-sm font-semibold text-petrol-800">
                  {formatMoney(option.priceMonthlyCents, locale)}
                  <span className="ml-1 text-xs font-normal text-muted">/ {t("label.perMonth")}</span>
                </p>
                <p className="mt-1 text-xs text-muted">
                  {t("agency.subscription.commissionRate")}:{" "}
                  {option.commissionRateBp !== null ? formatBasisPoints(option.commissionRateBp) : "—"}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {locale === "tr" ? option.descriptionTr : option.descriptionEn}
                </p>
                {isOwner && !isCurrent ? (
                  <div className="mt-3">
                    <ActionForm
                      action={startPlanChangeAction}
                      locale={locale}
                      submitLabel={t("pricing.choose")}
                      submitSize="sm"
                      submitVariant="secondary"
                      hidden={{ planId: option.id }}
                    >
                      <input type="hidden" name="confirm" value="1" />
                    </ActionForm>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("agency.subscription.invoices")} />
          {billing.invoices.length === 0 ? (
            <div className="p-5">
              <EmptyState title={t("agency.subscription.noInvoices")} />
            </div>
          ) : (
            <Table caption={t("agency.subscription.invoices")}>
              <thead>
                <tr>
                  <Th>{t("agency.subscription.invoiceNumber")}</Th>
                  <Th>{t("agency.subscription.invoiceAmount")}</Th>
                  <Th>{t("agency.subscription.invoiceStatus")}</Th>
                  <Th>{t("label.date")}</Th>
                </tr>
              </thead>
              <tbody>
                {billing.invoices.map((invoice) => {
                  const status = statusLabel(t, invoice.status);
                  return (
                    <tr key={invoice.id}>
                      <Td>{invoice.number}</Td>
                      <Td>{formatMoney(invoice.amountCents, locale)}</Td>
                      <Td>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </Td>
                      <Td>{formatDate(invoice.issuedAt, locale)}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader
            title={t("agency.subscription.commissionHistory")}
            description={t("agency.subscription.commissionHistoryHelp")}
          />
          {billing.commissionEntries.length === 0 ? (
            <div className="p-5">
              <EmptyState title={t("agency.subscription.ledgerEmpty")} />
            </div>
          ) : (
            <Table caption={t("agency.subscription.commissionHistory")}>
              <thead>
                <tr>
                  <Th>{t("admin.commissions.gross")}</Th>
                  <Th>{t("admin.commissions.rate")}</Th>
                  <Th>{t("admin.commissions.amount")}</Th>
                  <Th>{t("label.status")}</Th>
                </tr>
              </thead>
              <tbody>
                {billing.commissionEntries.map((entry) => {
                  const status = statusLabel(t, entry.status);
                  return (
                    <tr key={entry.id}>
                      <Td>{formatMoney(entry.grossAmountCents, locale)}</Td>
                      <Td>{formatBasisPoints(entry.rateBp)}</Td>
                      <Td>{formatMoney(entry.commissionCents, locale)}</Td>
                      <Td>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
      </div>

      <p className="text-xs text-muted">{t("agency.subscription.commissionNote")}</p>
    </div>
  );
}
