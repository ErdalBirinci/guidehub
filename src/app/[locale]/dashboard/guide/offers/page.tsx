import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { formatDate, formatDateRange } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { offerIsActionable } from "@/lib/domain/lifecycle";
import { statusLabel } from "@/lib/status";
import { respondToOfferAction } from "@/lib/actions/collaboration";
import { PageHeader } from "@/components/layout/site-chrome";
import { ActionForm, Field } from "@/components/ui/form";
import { Alert, Badge, Card, EmptyState, Input, Textarea } from "@/components/ui/primitives";

export const metadata = { title: "Offers" };

export default async function GuideOffersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const user = await requireGuide(locale);
  const t = getTranslator(locale);

  const offers = await prisma.offer.findMany({
    where: { guideProfileId: user.guideProfileId },
    include: { agency: true, listing: true, destinationCity: true, assignment: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const actionable = offers.filter((offer) => offerIsActionable(offer.status, offer.expiresAt));

  return (
    <div>
      <PageHeader title={t("guide.offers.title")} description={t("guide.offers.subtitle")} />

      {actionable.length > 0 ? (
        <div className="mb-4">
          <Alert tone="warning" title={t("guide.offers.awaiting")}>
            {t("guide.offers.paymentNote")}
          </Alert>
        </div>
      ) : null}

      {offers.length === 0 ? (
        <EmptyState title={t("guide.offers.empty")} description={t("guide.opportunities.empty")} />
      ) : (
        <ul className="space-y-4">
          {offers.map((offer) => {
            const status = statusLabel(t, offer.status);
            const canRespond = offerIsActionable(offer.status, offer.expiresAt);
            return (
              <li key={offer.id}>
                <Card className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-petrol-900">{offer.agency.name}</h2>
                        <Badge tone={status.tone}>{status.label}</Badge>
                        {offer.agency.verificationStatus === "VERIFIED" ? (
                          <Badge tone="success">✓ {t("label.verified")}</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-sm text-muted">
                        {offer.destinationCity.nameEn} · {formatDateRange(offer.startDate, offer.endDate, locale)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-semibold text-petrol-900">{formatMoney(offer.totalAmountCents, locale)}</p>
                      <p className="text-xs text-muted">
                        {formatMoney(offer.dailyRateCents, locale)} / {t("label.day")}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{t("guide.offers.terms")}</h3>
                      <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{offer.serviceDescription}</p>
                      {offer.conditions ? (
                        <p className="mt-2 whitespace-pre-line text-xs text-muted">{offer.conditions}</p>
                      ) : null}
                    </div>
                    <dl className="space-y-1.5 text-sm">
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">{t("guide.offers.expires")}</dt>
                        <dd className="font-medium">{formatDate(offer.expiresAt, locale)}</dd>
                      </div>
                      {offer.listing ? (
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted">{t("agency.offers.form.listing")}</dt>
                          <dd className="max-w-[60%] truncate text-right font-medium">{offer.listing.title}</dd>
                        </div>
                      ) : null}
                      {offer.assignment ? (
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted">{t("guide.nav.assignments")}</dt>
                          <dd>
                            <Link href={`/${locale}/dashboard/guide/assignments`} className="font-medium text-petrol-700 underline">
                              {t("action.view")}
                            </Link>
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                  </div>

                  {canRespond ? (
                    <div className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                      <ActionForm
                        action={respondToOfferAction}
                        locale={locale}
                        submitLabel={t("guide.offers.accept")}
                        submitVariant="primary"
                        hidden={{ offerId: offer.id, decision: "accept" }}
                      >
                        <p className="text-xs leading-relaxed text-muted">{t("guide.offers.paymentNote")}</p>
                      </ActionForm>
                      <ActionForm
                        action={respondToOfferAction}
                        locale={locale}
                        submitLabel={t("guide.offers.decline")}
                        submitVariant="secondary"
                        hidden={{ offerId: offer.id, decision: "decline" }}
                      >
                        <Field label={t("guide.offers.declineReason")} name="reason">
                          <Input id="reason" name="reason" maxLength={200} />
                        </Field>
                      </ActionForm>
                    </div>
                  ) : offer.status === "ACCEPTED" ? (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
                      <p className="text-sm text-emerald-800">{t("guide.offers.accepted")}</p>
                      <Link
                        href={`/${locale}/dashboard/guide/assignments`}
                        className="text-sm font-semibold text-petrol-700 underline"
                      >
                        {t("guide.assignments.agency")} · {t("action.view")}
                      </Link>
                    </div>
                  ) : offer.status === "EXPIRED" ? (
                    <p className="mt-4 border-t border-line pt-4 text-sm text-muted">{t("guide.offers.expiredNotice")}</p>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
