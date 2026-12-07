import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDate, toIsoDate } from "@/lib/dates";
import { getSetting } from "@/lib/settings";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, Card, CardHeader, DefinitionList, Input, Select, Textarea } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { savePromotionAction } from "@/lib/actions/admin";

export const metadata: Metadata = { title: "Promotions" };

export default async function AdminPromotionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const [promotion, plans, terms] = await Promise.all([
    prisma.promotion.findUnique({ where: { code: "first200" }, include: { _count: { select: { claims: true } } } }),
    prisma.subscriptionPlan.findMany({ where: { audience: "GUIDE", isActive: true }, orderBy: { sortOrder: "asc" } }),
    getSetting("promotion.first200.terms"),
  ]);

  if (!promotion) {
    return (
      <div>
        <PageHeader title={t("admin.promotions.title")} description={t("admin.promotions.subtitle")} />
        <Alert tone="warning">{t("admin.common.noResults")}</Alert>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title={t("admin.promotions.title")} description={t("admin.promotions.subtitle")} />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardHeader title={promotion.name} description={t("admin.promotions.claimedCount", { claimed: promotion.claimedCount, capacity: promotion.capacity })} />
          <div className="p-5">
            <DefinitionList
              items={[
                { label: t("admin.promotions.capacity"), value: promotion.capacity },
                { label: t("admin.promotions.claimed"), value: `${promotion.claimedCount} (${promotion._count.claims})` },
                {
                  label: t("admin.promotions.window"),
                  value: `${formatDate(promotion.startsAt, locale)} – ${formatDate(promotion.endsAt, locale)}`,
                },
                { label: t("admin.promotions.plan"), value: promotion.planCode },
                { label: t("admin.promotions.durationDays"), value: promotion.durationDays },
                {
                  label: t("label.status"),
                  value: promotion.isActive ? <Badge tone="success">{t("status.active")}</Badge> : <Badge tone="neutral">{t("admin.languages.inactive")}</Badge>,
                },
              ]}
            />
            <p className="mt-3 text-xs text-muted">{t("admin.promotions.remaining", { count: Math.max(0, promotion.capacity - promotion.claimedCount) })}</p>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("admin.settings.editPlan")} />
          <div className="p-5">
            <ActionForm action={savePromotionAction} locale={locale} submitLabel={t("action.saveChanges")} submitSize="sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("admin.promotions.capacity")} name="capacity" required>
                  <Input id="capacity" name="capacity" type="number" min={0} step={1} defaultValue={promotion.capacity} required />
                </Field>
                <Field label={t("admin.promotions.durationDays")} name="durationDays" required>
                  <Input id="durationDays" name="durationDays" type="number" min={1} max={3650} defaultValue={promotion.durationDays} required />
                </Field>
                <Field label={t("admin.promotions.windowStart")} name="startsAt" required>
                  <Input id="startsAt" name="startsAt" type="date" defaultValue={toIsoDate(promotion.startsAt)} required />
                </Field>
                <Field label={t("admin.promotions.windowEnd")} name="endsAt" required>
                  <Input id="endsAt" name="endsAt" type="date" defaultValue={toIsoDate(promotion.endsAt)} required />
                </Field>
                <Field label={t("admin.promotions.plan")} name="planCode" required>
                  <Select id="planCode" name="planCode" defaultValue={promotion.planCode}>
                    {plans.map((plan) => (
                      <option key={plan.code} value={plan.code}>
                        {plan.nameEn}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("admin.promotions.enabled")} name="isActive" required>
                  <Select id="isActive" name="isActive" defaultValue={promotion.isActive ? "true" : "false"}>
                    <option value="true">{t("common.yes")}</option>
                    <option value="false">{t("common.no")}</option>
                  </Select>
                </Field>
              </div>
              <Field label={t("admin.promotions.terms")} name="terms">
                <Textarea id="terms" name="terms" rows={4} defaultValue={String(terms)} maxLength={2000} />
              </Field>
              <p className="text-xs text-muted">
                {t("admin.promotions.claimedCount", { claimed: promotion.claimedCount, capacity: promotion.capacity })}
              </p>
            </ActionForm>
          </div>
        </Card>
      </div>
    </div>
  );
}
