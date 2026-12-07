import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { getCities, getCountries } from "@/lib/queries/reference";
import { formatDate } from "@/lib/dates";
import { AGENCY_TYPE_KEYS, statusLabel } from "@/lib/status";
import {
  saveAgencyDestinationsAction,
  saveCompanyProfileAction,
  submitAgencyVerificationAction,
  uploadAgencyLogoAction,
} from "@/lib/actions/agency";
import { PageHeader } from "@/components/layout/site-chrome";
import {
  Alert,
  Badge,
  Card,
  CardHeader,
  Checkbox,
  Input,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";

export default async function AgencyCompanyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const ctx = await requireAgency(locale);

  const [agency, countries, cities] = await Promise.all([
    prisma.agency.findUnique({
      where: { id: ctx.agencyId },
      include: {
        destinations: { include: { city: true } },
        logo: true,
        verifications: { orderBy: { createdAt: "desc" }, take: 3 },
      },
    }),
    getCountries(),
    getCities(),
  ]);
  if (!agency) notFound();

  const verification = statusLabel(t, agency.verificationStatus);
  const destinationIds = new Set(agency.destinations.map((destination) => destination.cityId));
  const canEdit = ctx.role === "OWNER" || ctx.role === "ADMIN";
  const isOwner = ctx.role === "OWNER";

  return (
    <div className="space-y-6">
      <PageHeader title={t("agency.company.title")} description={t("agency.company.subtitle")} />

      {!canEdit ? (
        <Alert tone="info">{t("agency.team.roleHelp")}</Alert>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t("agency.company.details")} />
          <div className="px-5 py-4">
            <ActionForm
              action={saveCompanyProfileAction}
              locale={locale}
              submitLabel={t("action.saveChanges")}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("agency.company.name")} name="name" required>
                  <Input id="name" name="name" required defaultValue={agency.name} maxLength={160} />
                </Field>
                <Field label={t("agency.company.type")} name="agencyType" required>
                  <Select id="agencyType" name="agencyType" defaultValue={agency.agencyType}>
                    {Object.entries(AGENCY_TYPE_KEYS).map(([value, key]) => (
                      <option key={value} value={value}>
                        {t(key)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("agency.company.country")} name="countryCode" required>
                  <Select id="countryCode" name="countryCode" defaultValue={agency.countryCode}>
                    {countries.map((country) => (
                      <option key={country.code} value={country.code}>
                        {locale === "tr" ? country.nameTr : country.nameEn}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={t("agency.company.city")} name="cityId">
                  <Select id="cityId" name="cityId" defaultValue={agency.cityId ?? ""}>
                    <option value="">{t("agency.company.noCity")}</option>
                    {countries.map((country) => (
                      <optgroup key={country.code} label={locale === "tr" ? country.nameTr : country.nameEn}>
                        {cities
                          .filter((city) => city.countryCode === country.code)
                          .map((city) => (
                            <option key={city.id} value={city.id}>
                              {locale === "tr" ? city.nameTr : city.nameEn}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </Select>
                </Field>
                <Field label={t("agency.company.registrationNumber")} name="registrationNumber">
                  <Input
                    id="registrationNumber"
                    name="registrationNumber"
                    defaultValue={agency.registrationNumber ?? ""}
                    maxLength={60}
                  />
                </Field>
                <Field label={t("agency.company.website")} name="website">
                  <Input
                    id="website"
                    name="website"
                    type="url"
                    defaultValue={agency.website ?? ""}
                    maxLength={200}
                    placeholder="https://"
                  />
                </Field>
                <Field label={t("agency.company.email")} name="email" required>
                  <Input id="email" name="email" type="email" required defaultValue={agency.email} />
                </Field>
                <Field label={t("agency.company.phone")} name="phone">
                  <Input id="phone" name="phone" defaultValue={agency.phone ?? ""} maxLength={32} />
                </Field>
              </div>

              <Field
                label={t("agency.company.markets")}
                name="customerMarkets"
                hint={t("agency.company.marketsHelp")}
              >
                <Input
                  id="customerMarkets"
                  name="customerMarkets"
                  defaultValue={agency.customerMarkets.join(", ")}
                  maxLength={300}
                  placeholder="DE, AT, CH"
                />
              </Field>

              <Field label={t("agency.company.description")} name="description">
                <Textarea
                  id="description"
                  name="description"
                  rows={5}
                  maxLength={3000}
                  defaultValue={agency.description ?? ""}
                />
              </Field>
            </ActionForm>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t("agency.company.logo")} />
            <div className="space-y-3 px-5 py-4">
              {agency.logoFileId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/files/${agency.logoFileId}`}
                  alt={agency.name}
                  className="h-16 w-16 rounded-lg border border-line object-contain bg-white p-1"
                />
              ) : (
                <p className="text-xs text-muted">—</p>
              )}
              <ActionForm
                action={uploadAgencyLogoAction}
                locale={locale}
                submitLabel={t("agency.company.uploadLogo")}
                submitSize="sm"
              >
                <Field label={t("agency.company.logo")} name="logo" required hint={t("agency.company.logoHelp")}>
                  <Input
                    id="logo"
                    name="logo"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    required
                    className="text-xs"
                  />
                </Field>
              </ActionForm>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("agency.company.verification")} />
            <div className="space-y-3 px-5 py-4">
              <Badge tone={verification.tone}>{verification.label}</Badge>
              {agency.verifiedAt ? (
                <p className="text-xs text-muted">
                  {t("agency.company.verifiedOn", { date: formatDate(agency.verifiedAt, locale) })}
                </p>
              ) : null}
              {agency.verificationStatus === "PENDING" ? (
                <Alert tone="info">{t("agency.company.pendingReview")}</Alert>
              ) : null}
              {agency.verificationStatus === "REJECTED" ? (
                <Alert tone="danger">{t("agency.company.verificationRejected")}</Alert>
              ) : null}
              <p className="text-xs leading-relaxed text-muted">{t("agency.company.verificationHelp")}</p>

              {isOwner && !["VERIFIED", "PENDING"].includes(agency.verificationStatus) ? (
                <ActionForm
                  action={submitAgencyVerificationAction}
                  locale={locale}
                  submitLabel={t("agency.company.submitVerification")}
                  submitSize="sm"
                  submitVariant="secondary"
                >
                  <input type="hidden" name="confirm" value="1" />
                </ActionForm>
              ) : null}

              {!isOwner ? <p className="text-[0.6875rem] text-muted">{t("agency.settings.onlyOwner")}</p> : null}

              {agency.verifications.length > 0 ? (
                <ul className="space-y-1 border-t border-line pt-2 text-[0.6875rem] text-muted">
                  {agency.verifications.map((entry) => (
                    <li key={entry.id}>
                      {statusLabel(t, entry.status).label} · {formatDate(entry.createdAt, locale)}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader title={t("agency.company.destinations")} description={t("agency.company.destinationsHelp")} />
        <div className="px-5 py-4">
          {canEdit ? (
            <ActionForm
              action={saveAgencyDestinationsAction}
              locale={locale}
              submitLabel={t("action.saveChanges")}
              submitSize="sm"
            >
              <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <legend className="sr-only">{t("agency.company.destinations")}</legend>
                {countries.map((country) => {
                  const countryCities = cities.filter((city) => city.countryCode === country.code);
                  if (countryCities.length === 0) return null;
                  return (
                    <div key={country.code} className="rounded-lg border border-line p-3">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                        {locale === "tr" ? country.nameTr : country.nameEn}
                      </p>
                      <div className="space-y-1.5">
                        {countryCities.map((city) => (
                          <label
                            key={city.id}
                            className="flex items-center gap-2 text-sm text-slate-700"
                          >
                            <Checkbox
                              name="cityIds"
                              value={city.id}
                              defaultChecked={destinationIds.has(city.id)}
                            />
                            {locale === "tr" ? city.nameTr : city.nameEn}
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </fieldset>
            </ActionForm>
          ) : (
            <p className="text-sm text-muted">
              {agency.destinations.map((destination) => destination.city.nameEn).join(", ") || "—"}
            </p>
          )}
        </div>
      </Card>

    </div>
  );
}
