import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { getGuideBilling } from "@/lib/queries/billing";
import { getPlans } from "@/lib/queries/reference";
import { env } from "@/lib/env";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { statusLabel } from "@/lib/status";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, ButtonLink, Card, CardHeader, DefinitionList, EmptyState, StatCard, Table, Td, Th } from "@/components/ui/primitives";

export default async function GuideSubscriptionPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const user = await requireGuide(locale);

  const [billing, plans, claim] = await Promise.all([
    getGuideBilling(user.id, user.guideProfileId),
    getPlans(),
    prisma.promotionClaim.findUnique({
      where: { userId: user.id },
      include: { promotion: true },
    }),
  ]);

  const guidePlans = plans.filter((plan) => plan.audience === "GUIDE");
  const subscription = billing.subscription;
  const currentCode = billing.entitlements?.planCode ?? "guide_starter";
  const planName = billing.entitlements
    ? locale === "tr"
      ? billing.entitlements.planNameTr
      : billing.entitlements.planNameEn
    : t("guide.subscription.noSubscription");
  const status = subscription ? statusLabel(t, subscription.status) : null;
  const limit = billing.entitlements?.applicationLimit ?? null;

  return (
    <>
      <PageHeader title={t("guide.subscription.title")} description={t("guide.subscription.subtitle")}>
        <ButtonLink href={`/${locale}/pricing`} variant="outline">
          {t("pricing.title")}
        </ButtonLink>
      </PageHeader>

      {!env.billingEnabled ? (
        <div className="mb-4">
          <Alert tone="warning" title={t("guide.subscription.billingNotConfigured")}>
            {t("guide.subscription.checkoutUnavailable")}
          </Alert>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("guide.subscription.currentPlan")}
          value={planName}
          hint={
            billing.entitlements
              ? billing.entitlements.priceMonthlyCents === 0
                ? t("guide.subscription.freePlan")
                : t("guide.subscription.perMonth", {
                    price: formatMoney(billing.entitlements.priceMonthlyCents, locale),
                  })
              : t("guide.subscription.freePlan")
          }
          tone="dark"
        />
        <StatCard
          label={t("guide.overview.subscription")}
          value={status ? status.label : t("status.active")}
          hint={
            subscription
              ? `${t("guide.subscription.renews")} ${formatDate(subscription.currentPeriodEnd, locale)}`
              : t("guide.subscription.noSubscription")
          }
        />
        <StatCard
          label={t("guide.subscription.applicationsUsed")}
          value={limit === null ? t("guide.subscription.unlimited") : `${billing.usedThisMonth} / ${limit}`}
          hint={t("guide.subscription.usage")}
        />
        <StatCard
          label={t("guide.subscription.promoEligible", { capacity: 200 })}
          value={claim ? t("status.active") : t("label.none")}
          hint={
            claim
              ? `${t("guide.subscription.promoEnds")}: ${formatDate(claim.promotion.endsAt, locale)}`
              : t("pricing.promo.title")
          }
          href={`/${locale}/pricing`}
        />
      </div>

      {claim ? (
        <div className="mt-4">
          <Alert tone="success" title={t("guide.subscription.promoEligible", { capacity: claim.promotion.capacity })}>
            {t("pricing.promo.terms")}: {formatDate(claim.promotion.endsAt, locale)}
          </Alert>
        </div>
      ) : null}

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <CardHeader title={t("guide.subscription.compare")} description={t("pricing.vatNote")} />
          <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
            {guidePlans.map((plan) => {
              const current = plan.code === currentCode;
              const features = Array.isArray(plan.features) ? (plan.features as string[]) : [];
              return (
                <div
                  key={plan.id}
                  className={`flex h-full flex-col rounded-xl border p-4 ${
                    current ? "border-petrol-800 bg-petrol-50/40" : "border-line bg-white"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold text-petrol-900">
                      {locale === "tr" ? plan.nameTr : plan.nameEn}
                    </h2>
                    {current ? <Badge tone="success">{t("guide.subscription.current")}</Badge> : null}
                  </div>
                  <p className="mt-1 text-lg font-semibold text-petrol-900">
                    {plan.priceMonthlyCents === 0
                      ? t("label.free")
                      : formatMoney(plan.priceMonthlyCents, locale)}
                    {plan.priceMonthlyCents > 0 ? (
                      <span className="text-xs font-normal text-muted"> / {t("label.perMonth")}</span>
                    ) : null}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {plan.applicationLimit === null
                      ? t("guide.subscription.unlimitedApplications")
                      : t("guide.opportunities.limitNote", {
                          limit: plan.applicationLimit,
                          used: billing.usedThisMonth,
                        })}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    {locale === "tr" ? plan.descriptionTr : plan.descriptionEn}
                  </p>
                  {features.length > 0 ? (
                    <ul className="mt-3 space-y-1 text-xs text-slate-700">
                      {features.map((feature) => (
                        <li key={feature} className="flex gap-1.5">
                          <span aria-hidden="true" className="text-emerald-600">
                            ✓
                          </span>
                          {feature}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="mt-auto pt-4">
                    {current ? (
                      <span className="text-xs font-medium text-muted">{t("guide.subscription.current")}</span>
                    ) : env.billingEnabled ? (
                      <Link
                        href={`/${locale}/contact?subject=${encodeURIComponent(`Plan change: ${plan.code}`)}`}
                        className="text-xs font-semibold text-petrol-700 underline underline-offset-2"
                      >
                        {t("guide.subscription.changePlan")}
                      </Link>
                    ) : (
                      <Link
                        href={`/${locale}/contact`}
                        className="text-xs font-semibold text-petrol-700 underline underline-offset-2"
                      >
                        {t("guide.subscription.contactSupport")}
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t("guide.subscription.planFeatures")} />
            <div className="p-5">
              <DefinitionList
                items={[
                  {
                    label: t("guide.subscription.applicationsUsed"),
                    value:
                      limit === null
                        ? t("guide.subscription.unlimitedApplications")
                        : t("guide.subscription.applicationsThisMonth", {
                            used: billing.usedThisMonth,
                            limit,
                          }),
                  },
                  {
                    label: t("guide.profile.ratesNote"),
                    value: t("guide.analytics.commission"),
                  },
                  {
                    label: t("guide.subscription.renews"),
                    value: subscription ? formatDate(subscription.currentPeriodEnd, locale) : "—",
                  },
                  {
                    label: t("label.plan"),
                    value: planName,
                  },
                ]}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title={t("guide.subscription.support")} />
            <div className="space-y-2 p-5 text-sm text-muted">
              <p>{t("guide.subscription.checkoutUnavailable")}</p>
              <Link
                href={`/${locale}/contact`}
                className="inline-block text-sm font-semibold text-petrol-700 underline underline-offset-2"
              >
                {t("guide.subscription.contactSupport")}
              </Link>
            </div>
          </Card>
        </div>
      </div>

      <Card className="mt-6">
        <CardHeader title={t("guide.subscription.invoices")} />
        <div className="p-5">
          {billing.invoices.length === 0 ? (
            <EmptyState title={t("guide.subscription.noInvoices")} />
          ) : (
            <Table caption={t("guide.subscription.invoices")}>
              <thead>
                <tr>
                  <Th>{t("guide.subscription.invoiceNumber")}</Th>
                  <Th>{t("guide.subscription.invoiceDate")}</Th>
                  <Th>{t("guide.subscription.invoiceAmount")}</Th>
                  <Th>{t("guide.subscription.invoiceStatus")}</Th>
                </tr>
              </thead>
              <tbody>
                {billing.invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <Td className="font-mono text-xs">{invoice.number}</Td>
                    <Td>{formatDate(invoice.issuedAt, locale)}</Td>
                    <Td>{formatMoney(invoice.amountCents + invoice.taxCents, locale, invoice.currency)}</Td>
                    <Td>
                      <Badge
                        tone={
                          invoice.status === "PAID"
                            ? "success"
                            : invoice.status === "UNCOLLECTIBLE"
                              ? "warning"
                              : "neutral"
                        }
                      >
                        {t(
                          invoice.status === "PAID"
                            ? "label.approved"
                            : invoice.status === "OPEN"
                              ? "status.open"
                              : invoice.status === "VOID"
                                ? "status.closed"
                                : "status.draft",
                        )}
                      </Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
      </Card>
    </>
  );
}
