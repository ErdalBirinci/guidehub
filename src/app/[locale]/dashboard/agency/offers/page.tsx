import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { addDays, formatDate, formatDateRange, toIsoDate, todayUtc } from "@/lib/dates";
import { centsToEuroString, formatMoney } from "@/lib/money";
import { statusLabel } from "@/lib/status";
import { createOfferAction, withdrawOfferAction } from "@/lib/actions/collaboration";
import { PageHeader } from "@/components/layout/site-chrome";
import { ActionForm, Field } from "@/components/ui/form";
import { Alert, Badge, ButtonLink, Card, EmptyState, Input, Select, Textarea } from "@/components/ui/primitives";

export const metadata = { title: "Offers" };

export default async function AgencyOffersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const ctx = await requireAgency(locale, "OPERATIONS");
  const t = getTranslator(locale);
  const query = await searchParams;
  const applicationId = typeof query.applicationId === "string" ? query.applicationId : undefined;
  const guideProfileId = typeof query.guideProfileId === "string" ? query.guideProfileId : undefined;

  const [offers, cities, application, guide] = await Promise.all([
    prisma.offer.findMany({
      where: { agencyId: ctx.agencyId },
      include: { guideProfile: true, destinationCity: true, listing: true, assignment: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.city.findMany({ where: { isActive: true }, include: { country: true }, orderBy: { nameEn: "asc" } }),
    applicationId
      ? prisma.application.findFirst({
          where: { id: applicationId, listing: { agencyId: ctx.agencyId } },
          include: { listing: true, guideProfile: true },
        })
      : null,
    guideProfileId
      ? prisma.guideProfile.findUnique({ where: { id: guideProfileId } })
      : null,
  ]);

  const targetGuide = application?.guideProfile ?? guide;
  const startDefault = application ? toIsoDate(application.listing.startDate) : toIsoDate(addDays(todayUtc(), 14));
  const endDefault = application ? toIsoDate(application.listing.endDate) : toIsoDate(addDays(todayUtc(), 15));
  const rateDefault = application
    ? centsToEuroString(application.requestedRateCents)
    : guide?.dailyRateCents
      ? centsToEuroString(guide.dailyRateCents)
      : "";

  return (
    <div>
      <PageHeader title={t("agency.offers.title")} description={t("agency.offers.subtitle")}>
        <ButtonLink href={`/${locale}/dashboard/agency/applications`} variant="outline" size="sm">
          {t("agency.nav.applications")}
        </ButtonLink>
      </PageHeader>

      {targetGuide ? (
        <Card className="mb-6">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-base font-semibold text-petrol-900">{t("agency.offers.form.title")}</h2>
            <p className="mt-1 text-sm text-muted">
              {targetGuide.displayName}
              {application ? ` · ${application.listing.title}` : ""}
            </p>
          </div>
          <div className="p-5">
            <ActionForm
              action={createOfferAction}
              locale={locale}
              submitLabel={t("agency.offers.form.send")}
              hidden={{
                guideProfileId: targetGuide.id,
                ...(application ? { applicationId: application.id, listingId: application.listingId } : {}),
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("agency.offers.form.destination")} name="destinationCityId" required>
                  <Select
                    id="destinationCityId"
                    name="destinationCityId"
                    defaultValue={application?.listing.cityId ?? guide?.baseCityId ?? ""}
                    required
                  >
                    <option value="">{t("common.any")}</option>
                    {cities.map((city) => (
                      <option key={city.id} value={city.id}>
                        {city.nameEn} ({city.countryCode})
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("agency.offers.form.dailyRate")} name="dailyRate" required>
                  <Input
                    id="dailyRate"
                    name="dailyRate"
                    inputMode="decimal"
                    defaultValue={rateDefault}
                    required
                    placeholder="320"
                  />
                </Field>
                <Field label={t("label.startDate")} name="startDate" required>
                  <Input id="startDate" name="startDate" type="date" defaultValue={startDefault} required />
                </Field>
                <Field label={t("label.endDate")} name="endDate" required>
                  <Input id="endDate" name="endDate" type="date" defaultValue={endDefault} required />
                </Field>
                <Field label={t("agency.offers.form.expiry")} name="expiresAt" required>
                  <Input id="expiresAt" name="expiresAt" type="date" defaultValue={toIsoDate(addDays(todayUtc(), 7))} required />
                </Field>
                <Field label={t("action.saveDraft")} name="intent">
                  <Select id="intent" name="intent" defaultValue="send">
                    <option value="send">{t("agency.offers.form.send")}</option>
                    <option value="draft">{t("agency.offers.form.saveDraft")}</option>
                  </Select>
                </Field>
              </div>
              <Field label={t("agency.offers.form.service")} name="serviceDescription" required hint={t("agency.offers.form.totalHelp")}>
                <Textarea id="serviceDescription" name="serviceDescription" rows={3} required minLength={20} />
              </Field>
              <Field label={t("agency.offers.form.conditions")} name="conditions">
                <Textarea id="conditions" name="conditions" rows={2} />
              </Field>
            </ActionForm>
          </div>
        </Card>
      ) : (
        <div className="mb-6">
          <Alert tone="info">{t("agency.offers.noEligible")}</Alert>
        </div>
      )}

      {offers.length === 0 ? (
        <EmptyState title={t("agency.offers.empty")} description={t("agency.applications.empty")} />
      ) : (
        <ul className="space-y-4">
          {offers.map((offer) => {
            const status = statusLabel(t, offer.status);
            const canWithdraw = ["DRAFT", "SENT", "VIEWED"].includes(offer.status);
            return (
              <li key={offer.id}>
                <Card className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-petrol-900">{offer.guideProfile.displayName}</h2>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-muted">
                        {offer.destinationCity.nameEn} · {formatDateRange(offer.startDate, offer.endDate, locale)}
                      </p>
                      {offer.listing ? <p className="text-xs text-muted">{offer.listing.title}</p> : null}
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-semibold text-petrol-900">{formatMoney(offer.totalAmountCents, locale)}</p>
                      <p className="text-xs text-muted">
                        {formatMoney(offer.dailyRateCents, locale)} / {t("label.day")}
                      </p>
                      <p className="text-xs text-muted">
                        {t("agency.offers.expires")}: {formatDate(offer.expiresAt, locale)}
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{offer.serviceDescription}</p>

                  <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
                    {offer.assignment ? (
                      <Link href={`/${locale}/dashboard/agency/assignments`} className="text-sm font-semibold text-petrol-700 underline">
                        {t("agency.offers.viewAssignment")}
                      </Link>
                    ) : null}
                    {canWithdraw ? (
                      <ActionForm
                        action={withdrawOfferAction}
                        locale={locale}
                        submitLabel={t("agency.offers.withdraw")}
                        submitVariant="secondary"
                        submitSize="sm"
                        hidden={{ offerId: offer.id }}
                        className="!space-y-0"
                      />
                    ) : null}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
