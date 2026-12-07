import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { getSettings, getMatchingWeights, DEFAULT_SETTINGS } from "@/lib/settings";
import { centsToEuroString } from "@/lib/money";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, Card, CardHeader, Input, Select, Textarea } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { savePlanAction, saveSettingAction, saveWeightsAction } from "@/lib/actions/admin";

export const metadata: Metadata = { title: "Platform settings" };

function SettingForm({
  locale,
  settingKey,
  label,
  value,
  type = "text",
  hint,
  submitLabel,
}: {
  locale: string;
  settingKey: string;
  label: string;
  value: string | number | boolean;
  type?: "text" | "number" | "boolean";
  hint?: string;
  submitLabel: string;
}) {
  return (
    <div className="border-b border-line py-3 last:border-0">
      <ActionForm
        action={saveSettingAction}
        locale={locale}
        submitLabel={submitLabel}
        submitVariant="secondary"
        submitSize="sm"
        hidden={{ key: settingKey }}
        className="space-y-0"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label htmlFor={`setting-${settingKey}`} className="mb-1.5 block text-sm font-medium text-petrol-900">
              {label}
            </label>
            {type === "boolean" ? (
              <Select
                id={`setting-${settingKey}`}
                name="value"
                defaultValue={value ? "true" : "false"}
              >
                <option value="true">true</option>
                <option value="false">false</option>
              </Select>
            ) : (
              <Input
                id={`setting-${settingKey}`}
                name="value"
                type={type === "number" ? "number" : "text"}
                defaultValue={String(value)}
                min={type === "number" ? 0 : undefined}
                step={type === "number" ? 1 : undefined}
              />
            )}
            {hint ? <p className="mt-1.5 text-xs text-muted">{hint}</p> : null}
          </div>
          <div className="pb-0.5">
            <span className="block text-[0.6875rem] text-muted">{settingKey}</span>
          </div>
        </div>
      </ActionForm>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <div className="px-5 py-2">{children}</div>
    </Card>
  );
}

export default async function AdminSettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const [settings, weights, plans] = await Promise.all([
    getSettings(),
    getMatchingWeights(),
    prisma.subscriptionPlan.findMany({ orderBy: [{ audience: "asc" }, { sortOrder: "asc" }] }),
  ]);

  const save = t("action.save");

  return (
    <div>
      <PageHeader title={t("admin.settings.title")} description={t("admin.settings.subtitle")} />

      <Alert tone="info">{t("admin.settings.planNote")}</Alert>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Section title={t("admin.settings.commission")} description={t("admin.settings.commissionDefault")}>
          <SettingForm
            locale={locale}
            settingKey="commission.defaultRateBp"
            label={t("admin.settings.commissionDefault")}
            value={Number(settings["commission.defaultRateBp"])}
            type="number"
            submitLabel={save}
          />
          <SettingForm
            locale={locale}
            settingKey="commission.proRateBp"
            label={t("admin.settings.commissionPro")}
            value={Number(settings["commission.proRateBp"])}
            type="number"
            submitLabel={save}
          />
          <SettingForm
            locale={locale}
            settingKey="commission.collection"
            label={t("admin.settings.pricing")}
            value={String(settings["commission.collection"])}
            hint="manual_invoice | provider_collected"
            submitLabel={save}
          />
          <SettingForm
            locale={locale}
            settingKey="billing.vatRateBp"
            label={t("admin.settings.vat")}
            value={Number(settings["billing.vatRateBp"])}
            type="number"
            submitLabel={save}
          />
        </Section>

        <Section title={t("admin.settings.operations")}>
          <SettingForm
            locale={locale}
            settingKey="platform.supportEmail"
            label={t("admin.settings.supportEmail")}
            value={String(settings["platform.supportEmail"])}
            submitLabel={save}
          />
          <SettingForm
            locale={locale}
            settingKey="billing.gracePeriodDays"
            label={t("admin.settings.graceDays")}
            value={Number(settings["billing.gracePeriodDays"])}
            type="number"
            submitLabel={save}
          />
          <SettingForm
            locale={locale}
            settingKey="listings.requireModeration"
            label={t("admin.settings.listingModeration")}
            value={Boolean(settings["listings.requireModeration"])}
            type="boolean"
            submitLabel={save}
          />
          <SettingForm
            locale={locale}
            settingKey="guide.verificationRequiredForListing"
            label={t("admin.settings.verificationRequired")}
            value={Boolean(settings["guide.verificationRequiredForListing"])}
            type="boolean"
            submitLabel={save}
          />
          <SettingForm
            locale={locale}
            settingKey="listings.maxOpenPerAgency"
            label={t("admin.settings.maxListings")}
            value={Number(settings["listings.maxOpenPerAgency"])}
            type="number"
            submitLabel={save}
          />
          <SettingForm
            locale={locale}
            settingKey="search.pageSize"
            label={t("admin.settings.pageSize")}
            value={Number(settings["search.pageSize"])}
            type="number"
            submitLabel={save}
          />
          <SettingForm
            locale={locale}
            settingKey="promotion.first200.enabled"
            label={t("admin.settings.promotionEnabled")}
            value={Boolean(settings["promotion.first200.enabled"])}
            type="boolean"
            submitLabel={save}
          />
          <SettingForm
            locale={locale}
            settingKey="promotion.first200.capacity"
            label={t("admin.settings.promotionCapacity")}
            value={Number(settings["promotion.first200.capacity"])}
            type="number"
            submitLabel={save}
          />
          <SettingForm
            locale={locale}
            settingKey="messaging.standardAgencyMonthlyLimit"
            label={t("admin.settings.maxListings")}
            value={Number(settings["messaging.standardAgencyMonthlyLimit"])}
            type="number"
            submitLabel={save}
          />
          <SettingForm
            locale={locale}
            settingKey="reviews.guideToAgencyEnabled"
            label={t("admin.reviews.title")}
            value={Boolean(settings["reviews.guideToAgencyEnabled"])}
            type="boolean"
            submitLabel={save}
          />
          <SettingForm
            locale={locale}
            settingKey="commission.notes"
            label={t("admin.common.note")}
            value={String(settings["commission.notes"])}
            submitLabel={save}
          />
        </Section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("admin.settings.matching")} description={t("admin.settings.weightsNote")} />
          <div className="p-5">
            <ActionForm action={saveWeightsAction} locale={locale} submitLabel={t("action.saveChanges")} submitSize="sm">
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["destination", t("search.filters.destination")],
                    ["language", t("label.languages")],
                    ["availability", t("label.availability")],
                    ["expertise", t("label.expertise")],
                    ["budget", t("label.budget")],
                    ["verified", t("label.verified")],
                    ["reputation", t("label.rating")],
                  ] as const
                ).map(([key, label]) => (
                  <Field key={key} label={label} name={key} required>
                    <Input
                      id={key}
                      name={key}
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      defaultValue={weights[key]}
                      required
                    />
                  </Field>
                ))}
              </div>
              <p className="text-xs text-muted">
                {t("admin.settings.weightsNote")} ·{" "}
                <Badge tone="petrol">
                  {Object.values(DEFAULT_SETTINGS["matching.weights"]).reduce((a, b) => a + b, 0)}
                </Badge>
              </p>
            </ActionForm>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("admin.settings.plans")} description={t("admin.settings.planNote")} />
          <div className="divide-y divide-line">
            {plans.map((plan) => (
              <div key={plan.id} className="p-5">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-petrol-900">{plan.nameEn}</p>
                  <Badge tone="petrol">{plan.audience}</Badge>
                  <span className="text-xs text-muted">{plan.code}</span>
                  {!plan.isActive ? <Badge tone="neutral">{t("admin.languages.inactive")}</Badge> : null}
                </div>
                <ActionForm
                  action={savePlanAction}
                  locale={locale}
                  submitLabel={t("admin.settings.editPlan")}
                  submitVariant="secondary"
                  submitSize="sm"
                  hidden={{ planId: plan.id }}
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor={`price-${plan.id}`} className="mb-1.5 block text-sm font-medium text-petrol-900">
                        {t("admin.settings.planPriceEuro")}
                      </label>
                      <Input
                        id={`price-${plan.id}`}
                        name="priceEuro"
                        defaultValue={centsToEuroString(plan.priceMonthlyCents)}
                        inputMode="decimal"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor={`limit-${plan.id}`} className="mb-1.5 block text-sm font-medium text-petrol-900">
                        {t("admin.settings.planLimit")}
                      </label>
                      <Input
                        id={`limit-${plan.id}`}
                        name="applicationLimit"
                        type="number"
                        min={0}
                        defaultValue={plan.applicationLimit ?? ""}
                      />
                      <p className="mt-1.5 text-xs text-muted">{t("admin.settings.unlimitedHint")}</p>
                    </div>
                    <div>
                      <label htmlFor={`commission-${plan.id}`} className="mb-1.5 block text-sm font-medium text-petrol-900">
                        {t("admin.settings.planCommission")}
                      </label>
                      <Input
                        id={`commission-${plan.id}`}
                        name="commissionRateBp"
                        type="number"
                        min={0}
                        max={10000}
                        defaultValue={plan.commissionRateBp ?? ""}
                      />
                    </div>
                  </div>
                </ActionForm>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title={t("admin.settings.pricing")} description={t("admin.commissions.outstandingNote")} />
        <div className="p-5">
          <Field label={t("admin.common.note")} name="policyNote">
            <Textarea
              id="policyNote"
              name="policyNote"
              rows={3}
              readOnly
              defaultValue={String(settings["commission.notes"])}
            />
          </Field>
          <p className="mt-2 text-xs text-muted">{t("admin.settings.value")}: collection policy — manual invoice.</p>
        </div>
      </Card>
    </div>
  );
}
