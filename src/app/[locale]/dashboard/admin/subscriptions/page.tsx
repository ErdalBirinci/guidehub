import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { formatBasisPoints } from "@/lib/domain/commission";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, Card, EmptyState, Select, Table, Td, Th } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { cancelSubscriptionAction, changeSubscriptionPlanAction } from "@/lib/actions/admin";
import { StateBadge } from "../_components";

export const metadata: Metadata = { title: "Subscriptions" };

export default async function AdminSubscriptionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const [subscriptions, plans] = await Promise.all([
    prisma.subscription.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        plan: true,
        user: { select: { id: true, firstName: true, lastName: true, email: true, role: true } },
        agency: { select: { id: true, name: true } },
        payments: { where: { status: "SUCCEEDED" }, select: { amountCents: true } },
      },
    }),
    prisma.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: [{ audience: "asc" }, { sortOrder: "asc" }] }),
  ]);

  const activeCount = subscriptions.filter((subscription) => ["ACTIVE", "TRIALING"].includes(subscription.status)).length;
  const guidePlans = plans.filter((plan) => plan.audience === "GUIDE");
  const agencyPlans = plans.filter((plan) => plan.audience === "AGENCY");

  return (
    <div>
      <PageHeader title={t("admin.subscriptions.title")} description={t("admin.subscriptions.subtitle")} />

      <Alert tone="info">{t("admin.subscriptions.mrrNote")}</Alert>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-muted">{t("admin.overview.activeSubscriptions")}</p>
          <p className="mt-1 text-2xl font-semibold text-petrol-900">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-line bg-white p-4">
          <p className="text-xs uppercase tracking-wide text-muted">{t("admin.subscriptions.mrrNote")}</p>
          <p className="mt-1 text-sm text-slate-700">
            {formatMoney(
              subscriptions.reduce((sum, subscription) => sum + subscription.payments.reduce((inner, payment) => inner + payment.amountCents, 0), 0),
              locale,
            )}
          </p>
        </div>
      </div>

      {subscriptions.length === 0 ? (
        <div className="mt-4">
          <EmptyState title={t("admin.subscriptions.noSubscriptions")} />
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {subscriptions.map((subscription) => {
            const eligiblePlans = subscription.agencyId ? agencyPlans : guidePlans;
            return (
              <Card key={subscription.id}>
                <div className="grid gap-4 p-5 lg:grid-cols-[1.4fr_1fr]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-petrol-900">
                        {subscription.agency?.name ?? `${subscription.user.firstName} ${subscription.user.lastName}`}
                      </p>
                      <Badge tone={subscription.agencyId ? "petrol" : "info"}>
                        {subscription.agencyId ? t("admin.subscriptions.agency") : t("admin.subscriptions.guide")}
                      </Badge>
                      <StateBadge t={t} status={subscription.status} />
                      {subscription.promoGrant ? <Badge tone="orange">{t("admin.subscriptions.promo")}</Badge> : null}
                    </div>
                    <p className="mt-1 text-xs text-muted">{subscription.user.email}</p>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                      <dt className="text-muted">{t("admin.subscriptions.plan")}</dt>
                      <dd>
                        {subscription.plan.nameEn} · {formatMoney(subscription.plan.priceMonthlyCents, locale)} /{" "}
                        {t("label.perMonth")}
                        {subscription.plan.commissionRateBp !== null ? (
                          <span className="ml-2 text-xs text-muted">
                            {formatBasisPoints(subscription.plan.commissionRateBp)}
                          </span>
                        ) : null}
                      </dd>
                      <dt className="text-muted">{t("admin.subscriptions.period")}</dt>
                      <dd>
                        {formatDate(subscription.currentPeriodStart, locale)} –{" "}
                        {formatDate(subscription.currentPeriodEnd, locale)}
                      </dd>
                      <dt className="text-muted">{t("admin.subscriptions.provider")}</dt>
                      <dd>{subscription.provider}</dd>
                      <dt className="text-muted">{t("admin.users.registered")}</dt>
                      <dd>{formatDate(subscription.createdAt, locale)}</dd>
                    </dl>
                  </div>

                  <div className="rounded-lg border border-line bg-sand/40 p-4">
                    <ActionForm
                      action={changeSubscriptionPlanAction}
                      locale={locale}
                      submitLabel={t("admin.subscriptions.changePlan")}
                      submitVariant="secondary"
                      submitSize="sm"
                      hidden={{ subscriptionId: subscription.id }}
                    >
                      <Field label={t("admin.subscriptions.plan")} name="planId" required>
                        <Select id="planId" name="planId" defaultValue={subscription.planId}>
                          {eligiblePlans.map((plan) => (
                            <option key={plan.id} value={plan.id}>
                              {plan.nameEn}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </ActionForm>

                    {subscription.status !== "CANCELED" ? (
                      <div className="mt-3">
                        <ActionForm
                          action={cancelSubscriptionAction}
                          locale={locale}
                          submitLabel={t("admin.subscriptions.cancel")}
                          submitVariant="danger"
                          submitSize="sm"
                          hidden={{ subscriptionId: subscription.id }}
                          className="space-y-0"
                        >
                          <span className="sr-only">{t("admin.subscriptions.cancel")}</span>
                        </ActionForm>
                      </div>
                    ) : null}

                    <p className="mt-3 text-[0.6875rem] leading-relaxed text-muted">
                      {t("admin.settings.planNote")}
                    </p>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card className="mt-6">
        <Table caption={t("admin.subscriptions.title")}>
          <thead>
            <tr>
              <Th>{t("admin.subscriptions.account")}</Th>
              <Th>{t("admin.subscriptions.plan")}</Th>
              <Th>{t("label.status")}</Th>
              <Th>{t("admin.subscriptions.period")}</Th>
            </tr>
          </thead>
          <tbody>
            {subscriptions.map((subscription) => (
              <tr key={subscription.id}>
                <Td>{subscription.agency?.name ?? subscription.user.email}</Td>
                <Td>{subscription.plan.nameEn}</Td>
                <Td>
                  <StateBadge t={t} status={subscription.status} />
                </Td>
                <Td>{formatDate(subscription.currentPeriodEnd, locale)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
