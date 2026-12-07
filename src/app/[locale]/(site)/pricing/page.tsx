import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { getPlans } from "@/lib/queries/reference";
import { getSetting, getSettings } from "@/lib/settings";
import { formatMoney } from "@/lib/money";
import { Badge, ButtonLink, Card, SectionHeading } from "@/components/ui/primitives";

export const metadata = { title: "Pricing" };

export default async function PricingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const [plans, settings, promoTerms] = await Promise.all([
    getPlans(),
    getSettings(),
    getSetting("promotion.first200.terms"),
  ]);
  const guidePlans = plans.filter((plan) => plan.audience === "GUIDE");
  const agencyPlans = plans.filter((plan) => plan.audience === "AGENCY");
  const capacity = Number(settings["promotion.first200.capacity"] ?? 200);

  const planCard = (plan: (typeof plans)[number], highlight = false) => {
    const features = Array.isArray(plan.features) ? (plan.features as string[]) : [];
    return (
      <Card key={plan.id} className={`flex h-full flex-col p-6 ${highlight ? "border-petrol-300 ring-1 ring-petrol-200" : ""}`}>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-lg font-semibold text-petrol-900">{locale === "tr" ? plan.nameTr : plan.nameEn}</h3>
          {highlight ? <Badge tone="orange">{t("pricing.popular")}</Badge> : null}
        </div>
        <p className="mt-1 text-xs text-muted">{locale === "tr" ? plan.descriptionTr : plan.descriptionEn}</p>
        <p className="mt-4 text-3xl font-bold text-petrol-900">
          {plan.priceMonthlyCents === 0 ? t("label.free") : formatMoney(plan.priceMonthlyCents, locale)}
          {plan.priceMonthlyCents > 0 ? (
            <span className="ml-1 text-sm font-normal text-muted">/ {t("label.perMonth")}</span>
          ) : null}
        </p>
        {plan.commissionRateBp !== null ? (
          <p className="mt-1 text-xs font-medium text-petrol-600">
            {t("agency.subscription.commissionRate")}: {(plan.commissionRateBp / 100).toFixed(0)}%
          </p>
        ) : null}
        {plan.audience === "GUIDE" ? (
          <p className="mt-1 text-xs text-turquoise-700">{t("pricing.guideFreeNote")}</p>
        ) : null}
        <ul className="mt-4 flex-1 space-y-2 border-t border-line pt-4 text-sm text-slate-700">
          {features.map((feature) => (
            <li key={feature} className="flex gap-2">
              <span className="text-petrol-500" aria-hidden="true">
                ✓
              </span>
              {feature}
            </li>
          ))}
          {plan.applicationLimit !== null ? (
            <li className="text-xs text-muted">
              {t("agency.settings.planLimit")}: {plan.applicationLimit}
            </li>
          ) : null}
        </ul>
        <div className="mt-5">
          <ButtonLink
            href={plan.audience === "GUIDE" ? `/${locale}/register/guide` : `/${locale}/register/agency`}
            variant={highlight ? "primary" : "outline"}
            size="sm"
            className="w-full"
          >
            {plan.priceMonthlyCents === 0 ? t("action.start") : t("pricing.choose")}
          </ButtonLink>
        </div>
      </Card>
    );
  };

  return (
    <div>
      <section className="border-b border-line bg-sand py-12">
        <div className="container-page">
          <SectionHeading eyebrow={t("pricing.monthly")} title={t("pricing.title")} description={t("pricing.subtitle")} />
          <p className="mt-4 max-w-2xl rounded-lg border border-line bg-white px-4 py-3 text-xs text-muted">
            {t("pricing.vatNote")}
          </p>
        </div>
      </section>

      <section className="py-12">
        <div className="container-page">
          <h2 className="text-xl font-semibold text-petrol-900">{t("pricing.guidePlans")}</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {guidePlans.map((plan) => planCard(plan, plan.code === "guide_pro"))}
          </div>

          <h2 className="mt-12 text-xl font-semibold text-petrol-900">{t("pricing.agencyPlans")}</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {agencyPlans.map((plan) => planCard(plan, plan.code === "agency_pro"))}
          </div>

          <div className="mt-8 rounded-xl border border-turquoise-200 bg-turquoise-50 p-6">
            <h2 className="text-lg font-semibold text-petrol-900">{t("pricing.promo.title")}</h2>
            <p className="mt-2 max-w-3xl text-sm text-slate-700">{t("pricing.promo.body", { capacity })}</p>
            <p className="mt-3 max-w-3xl text-xs text-muted">{String(promoTerms)}</p>
          </div>

          <div className="mt-8 rounded-xl border border-line bg-white p-6">
            <h2 className="text-lg font-semibold text-petrol-900">{t("pricing.commissionNote")}</h2>
            <p className="mt-2 text-sm text-muted">{t("pricing.faq.4.a")}</p>
            <p className="mt-2 text-sm text-muted">{t("home.faq.3.a")}</p>
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-sand py-12">
        <div className="container-page grid gap-8 lg:grid-cols-[0.7fr_1.3fr]">
          <SectionHeading title={t("pricing.faq.title")} />
          <div className="divide-y divide-line rounded-xl border border-line bg-white">
            {[1, 2, 3, 4].map((index) => (
              <details key={index} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-petrol-900 [&::-webkit-details-marker]:hidden">
                  {t(`pricing.faq.${index}.q` as never)}
                  <span className="text-muted transition-transform group-open:rotate-45" aria-hidden="true">
                    +
                  </span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-muted">{t(`pricing.faq.${index}.a` as never)}</p>
              </details>
            ))}
          </div>
        </div>
        <div className="container-page mt-8 text-center">
          <Link href={`/${locale}/contact`} className="text-sm font-semibold text-petrol-700 underline">
            {t("pricing.contactSales")}
          </Link>
        </div>
      </section>
    </div>
  );
}
