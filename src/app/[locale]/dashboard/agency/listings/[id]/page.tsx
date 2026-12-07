import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { getSetting } from "@/lib/settings";
import { firstParam } from "@/lib/search-params";
import { formatDate, formatDateRange, todayUtc } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { GUIDE_TYPE_KEYS, statusLabel } from "@/lib/status";
import {
  deleteListingFormAction,
  duplicateListingAction,
  setListingStatusAction,
} from "@/lib/actions/listings";
import { PageHeader } from "@/components/layout/site-chrome";
import {
  Alert,
  Badge,
  ButtonLink,
  Card,
  CardHeader,
  DefinitionList,
  EmptyState,
  Select,
  Table,
  Td,
  Th,
} from "@/components/ui/primitives";
import { ActionForm, ConfirmSubmit, Field } from "@/components/ui/form";
import { ApplicationActions } from "../../applications/application-actions";

export default async function ListingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const ctx = await requireAgency(locale, "OPERATIONS");
  const sp = await searchParams;
  const justCreated = firstParam(sp, "created") === "1";

  const listing = await prisma.jobListing.findFirst({
    where: { id, agencyId: ctx.agencyId, deletedAt: null },
    include: {
      city: { include: { country: true } },
      languages: { include: { language: true } },
      expertise: { include: { category: true } },
      applications: {
        include: {
          guideProfile: { include: { user: { select: { id: true } } } },
        },
        orderBy: { createdAt: "desc" },
      },
      offers: {
        include: { guideProfile: { select: { displayName: true } } },
        orderBy: { createdAt: "desc" },
        take: 10,
      },
    },
  });
  if (!listing) notFound();

  // Opening the listing marks new applications as viewed for the candidate list.
  if (listing.applications.some((application) => application.status === "SUBMITTED")) {
    await prisma.application.updateMany({
      where: { listingId: listing.id, status: "SUBMITTED" },
      data: { status: "VIEWED" },
    });
  }

  const moderation = env.listingModeration || Boolean(await getSetting("listings.requireModeration"));
  const statusInfo = statusLabel(t, listing.status);
  const deadlinePassed = listing.applicationDeadline < todayUtc();
  const anotherAccepted = listing.applications.some((application) => application.status === "ACCEPTED");
  const editable = ["DRAFT", "PAUSED", "PENDING_APPROVAL"].includes(listing.status);
  const canPublish = listing.status === "DRAFT" || listing.status === "PAUSED";

  return (
    <div className="space-y-6">
      <PageHeader title={listing.title} description={listing.city.nameEn}>
        <ButtonLink href={`/${locale}/dashboard/agency/listings`} variant="outline">
          {t("agency.listings.backTo")}
        </ButtonLink>
        {editable ? (
          <ButtonLink href={`/${locale}/dashboard/agency/listings/${listing.id}/edit`} variant="secondary">
            {t("action.edit")}
          </ButtonLink>
        ) : null}
      </PageHeader>

      {justCreated ? <Alert tone="success">{t("agency.listings.created")}</Alert> : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title={t("agency.listings.detailsTitle")}
            action={<Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>}
          />
          <div className="space-y-4 px-5 py-4">
            {listing.status === "PENDING_APPROVAL" ? (
              <Alert tone="warning">{t("agency.listings.pendingApproval")}</Alert>
            ) : null}
            {listing.status === "PAUSED" ? (
              <Alert tone="info">{t("agency.listings.pausedHint")}</Alert>
            ) : null}
            {listing.moderationNote ? (
              <Alert tone="warning" title={t("admin.listings.moderationNote")}>
                {listing.moderationNote}
              </Alert>
            ) : null}

            <DefinitionList
              items={[
                {
                  label: t("agency.listings.dates"),
                  value: formatDateRange(listing.startDate, listing.endDate, locale),
                },
                {
                  label: t("agency.listings.applicationDeadlineShort"),
                  value: formatDate(listing.applicationDeadline, locale),
                },
                { label: t("label.groupSize"), value: listing.groupSize },
                {
                  label: t("agency.listings.budgetPerDay"),
                  value: formatMoney(listing.dailyBudgetCents, locale),
                },
                {
                  label: t("label.languages"),
                  value: listing.languages.map((language) => language.language.nameNative).join(", ") || "—",
                },
                {
                  label: t("label.expertise"),
                  value:
                    listing.expertise
                      .map((category) =>
                        locale === "tr" ? category.category.nameTr : category.category.nameEn,
                      )
                      .join(", ") || "—",
                },
                {
                  label: t("agency.listings.form.guideType"),
                  value: listing.guideType ? t(GUIDE_TYPE_KEYS[listing.guideType]) : t("common.any"),
                },
                {
                  label: t("agency.listings.expires"),
                  value: listing.publishedUntil ? formatDate(listing.publishedUntil, locale) : "—",
                },
              ]}
            />

            <div>
              <h3 className="text-sm font-semibold text-petrol-900">{t("agency.listings.form.description")}</h3>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{listing.description}</p>
            </div>
            {listing.requirements ? (
              <div>
                <h3 className="text-sm font-semibold text-petrol-900">{t("agency.listings.form.requirements")}</h3>
                <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{listing.requirements}</p>
              </div>
            ) : null}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t("agency.listings.currentStatus")} />
            <div className="space-y-3 px-5 py-4 text-sm">
              <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
              <p className="text-xs text-muted">{t("agency.listings.statusHelp")}</p>

              {canPublish ? (
                <ActionForm
                  action={setListingStatusAction}
                  locale={locale}
                  submitLabel={
                    moderation
                      ? t("agency.listings.submitForApproval")
                      : t("agency.listings.form.publish")
                  }
                  submitSize="sm"
                  hidden={{ listingId: listing.id, target: "PUBLISHED" }}
                >
                  <Field label={t("agency.listings.durationLabel")} name="durationDays">
                    <Select id="durationDays" name="durationDays" defaultValue="14" className="py-1.5 text-xs">
                      <option value="7">{t("agency.listings.durationDays", { days: 7 })}</option>
                      <option value="14">{t("agency.listings.durationDays", { days: 14 })}</option>
                      <option value="30">{t("agency.listings.durationDays", { days: 30 })}</option>
                    </Select>
                  </Field>
                </ActionForm>
              ) : null}

              {listing.status === "PUBLISHED" ? (
                <ActionForm
                  action={setListingStatusAction}
                  locale={locale}
                  submitLabel={t("action.pause")}
                  submitVariant="secondary"
                  submitSize="sm"
                  hidden={{ listingId: listing.id, target: "PAUSED" }}
                >
                  <input type="hidden" name="confirm" value="1" />
                </ActionForm>
              ) : null}

              {["DRAFT", "PAUSED", "PENDING_APPROVAL", "PUBLISHED"].includes(listing.status) ? (
                <ActionForm
                  action={setListingStatusAction}
                  locale={locale}
                  submitLabel={t("action.close")}
                  submitVariant="secondary"
                  submitSize="sm"
                  hidden={{ listingId: listing.id, target: "CLOSED" }}
                >
                  <input type="hidden" name="confirm" value="1" />
                </ActionForm>
              ) : null}

              <ActionForm
                action={duplicateListingAction}
                locale={locale}
                submitLabel={t("agency.listings.duplicate")}
                submitVariant="secondary"
                submitSize="sm"
                hidden={{ listingId: listing.id }}
              >
                <input type="hidden" name="confirm" value="1" />
              </ActionForm>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("agency.listings.delete")} />
            <div className="space-y-2 px-5 py-4">
              <p className="text-xs text-muted">{t("agency.listings.deleteConfirm")}</p>
              <form action={deleteListingFormAction}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="listingId" value={listing.id} />
                <ConfirmSubmit
                  label={t("agency.listings.delete")}
                  title={t("agency.listings.deleteTitle")}
                  description={t("agency.listings.deleteConfirm")}
                  confirmLabel={t("action.delete")}
                  cancelLabel={t("action.cancel")}
                />
              </form>
            </div>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader
          title={t("agency.applications.title")}
          description={t("agency.applications.subtitle")}
          action={
            <span className="text-xs text-muted">
              {t("agency.listings.applicantCount", { count: listing.applications.length })}
            </span>
          }
        />
        {listing.applications.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title={t("agency.listings.noApplicationsTitle")}
              description={t("agency.listings.noApplicantsHelp")}
            />
          </div>
        ) : (
          <Table caption={t("agency.applications.title")}>
            <thead>
              <tr>
                <Th>{t("agency.applications.candidate")}</Th>
                <Th>{t("agency.applications.requestedRate")}</Th>
                <Th>{t("agency.applications.availability")}</Th>
                <Th>{t("agency.applications.message")}</Th>
                <Th>{t("label.status")}</Th>
                <Th>{t("action.manage")}</Th>
              </tr>
            </thead>
            <tbody>
              {listing.applications.map((application) => {
                const status = statusLabel(t, application.status);
                return (
                  <tr key={application.id}>
                    <Td>
                      <Link
                        href={`/${locale}/guides/${application.guideProfileId}`}
                        className="font-medium text-petrol-800 hover:underline"
                      >
                        {application.guideProfile.displayName}
                      </Link>
                      <p className="mt-0.5 text-[0.6875rem] text-muted">
                        {t("agency.applications.applied", {
                          date: formatDate(application.createdAt, locale),
                        })}
                      </p>
                    </Td>
                    <Td>{formatMoney(application.requestedRateCents, locale)}</Td>
                    <Td>{application.availabilityConfirmed ? t("common.yes") : t("common.no")}</Td>
                    <Td>
                      <p className="max-w-md whitespace-pre-line text-xs text-slate-700">
                        {application.coverMessage}
                      </p>
                      {application.decisionNote ? (
                        <p className="mt-1 text-[0.6875rem] text-muted">
                          {t("agency.applications.decisionNote")}: {application.decisionNote}
                        </p>
                      ) : null}
                    </Td>
                    <Td>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </Td>
                    <Td>
                      <ApplicationActions
                        applicationId={application.id}
                        locale={locale}
                        t={t}
                        status={application.status}
                        deadlinePassed={deadlinePassed}
                        anotherAccepted={anotherAccepted && application.status !== "ACCEPTED"}
                      />
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      {listing.offers.length > 0 ? (
        <Card>
          <CardHeader
            title={t("agency.offers.title")}
            action={
              <Link
                href={`/${locale}/dashboard/agency/offers`}
                className="text-xs font-semibold text-petrol-700 hover:underline"
              >
                {t("action.viewAll")}
              </Link>
            }
          />
          <Table caption={t("agency.offers.title")}>
            <thead>
              <tr>
                <Th>{t("agency.offers.form.guide")}</Th>
                <Th>{t("label.total")}</Th>
                <Th>{t("agency.offers.expires")}</Th>
                <Th>{t("label.status")}</Th>
              </tr>
            </thead>
            <tbody>
              {listing.offers.map((offer) => {
                const offerStatus = statusLabel(t, offer.status);
                return (
                  <tr key={offer.id}>
                    <Td>{offer.guideProfile.displayName}</Td>
                    <Td>{formatMoney(offer.totalAmountCents, locale)}</Td>
                    <Td>{formatDate(offer.expiresAt, locale)}</Td>
                    <Td>
                      <Badge tone={offerStatus.tone}>{offerStatus.label}</Badge>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      ) : null}
    </div>
  );
}
