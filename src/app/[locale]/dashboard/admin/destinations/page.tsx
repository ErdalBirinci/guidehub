import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/layout/site-chrome";
import { Badge, Card, CardHeader, Input, Select, Table, Td, Th } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/form";
import { createCityAction, createCountryAction, toggleCityAction, toggleCountryAction } from "@/lib/actions/admin";

export const metadata: Metadata = { title: "Destinations" };

export default async function AdminDestinationsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const countries = await prisma.country.findMany({
    orderBy: { nameEn: "asc" },
    include: {
      cities: { orderBy: { nameEn: "asc" } },
      _count: { select: { cities: true, agencies: true, listings: true } },
    },
  });

  return (
    <div>
      <PageHeader title={t("admin.destinations.title")} description={t("admin.destinations.subtitle")} />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.6fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader title={t("admin.destinations.addCountry")} />
            <div className="p-5">
              <ActionForm action={createCountryAction} locale={locale} submitLabel={t("action.create")} submitSize="sm" resetOnSuccess>
                <div>
                  <label htmlFor="country-code" className="mb-1.5 block text-sm font-medium text-petrol-900">
                    {t("admin.destinations.code")}
                  </label>
                  <Input id="country-code" name="code" maxLength={2} required placeholder="FI" />
                </div>
                <div>
                  <label htmlFor="country-nameEn" className="mb-1.5 block text-sm font-medium text-petrol-900">
                    {t("admin.destinations.nameEn")}
                  </label>
                  <Input id="country-nameEn" name="nameEn" required maxLength={80} />
                </div>
                <div>
                  <label htmlFor="country-nameTr" className="mb-1.5 block text-sm font-medium text-petrol-900">
                    {t("admin.destinations.nameTr")}
                  </label>
                  <Input id="country-nameTr" name="nameTr" required maxLength={80} />
                </div>
              </ActionForm>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("admin.destinations.addCity")} />
            <div className="p-5">
              <ActionForm action={createCityAction} locale={locale} submitLabel={t("action.create")} submitSize="sm" resetOnSuccess>
                <div>
                  <label htmlFor="city-countryCode" className="mb-1.5 block text-sm font-medium text-petrol-900">
                    {t("label.country")}
                  </label>
                  <Select id="city-countryCode" name="countryCode" required defaultValue="">
                    <option value="">{t("admin.common.none")}</option>
                    {countries.map((country) => (
                      <option key={country.code} value={country.code}>
                        {country.nameEn}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label htmlFor="city-nameEn" className="mb-1.5 block text-sm font-medium text-petrol-900">
                    {t("admin.destinations.nameEn")}
                  </label>
                  <Input id="city-nameEn" name="nameEn" required maxLength={80} />
                </div>
                <div>
                  <label htmlFor="city-nameTr" className="mb-1.5 block text-sm font-medium text-petrol-900">
                    {t("admin.destinations.nameTr")}
                  </label>
                  <Input id="city-nameTr" name="nameTr" required maxLength={80} />
                </div>
                <div>
                  <label htmlFor="city-slug" className="mb-1.5 block text-sm font-medium text-petrol-900">
                    {t("admin.destinations.slug")}
                  </label>
                  <Input id="city-slug" name="slug" required maxLength={80} placeholder="helsinki" />
                </div>
                <div>
                  <label htmlFor="city-aliases" className="mb-1.5 block text-sm font-medium text-petrol-900">
                    {t("admin.destinations.aliases")}
                  </label>
                  <Input id="city-aliases" name="aliases" maxLength={300} placeholder="Helsingfors, Stadi" />
                  <p className="mt-1.5 text-xs text-muted">{t("admin.destinations.aliasesHint")}</p>
                </div>
              </ActionForm>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          {countries.map((country) => (
            <Card key={country.code}>
              <CardHeader
                title={`${country.nameEn} · ${country.nameTr}`}
                description={`${country.code} · ${country._count.cities} ${t("admin.destinations.cities").toLowerCase()}`}
                action={
                  <div className="flex items-center gap-2">
                    {country.isActive ? (
                      <Badge tone="success">{t("admin.destinations.active")}</Badge>
                    ) : (
                      <Badge tone="neutral">{t("admin.languages.inactive")}</Badge>
                    )}
                    <ActionForm
                      action={toggleCountryAction}
                      locale={locale}
                      submitLabel={country.isActive ? t("admin.destinations.deactivate") : t("admin.destinations.activate")}
                      submitVariant="secondary"
                      submitSize="sm"
                      hidden={{ code: country.code }}
                      className="space-y-0"
                    >
                      <span className="sr-only">{t("admin.destinations.deactivate")}</span>
                    </ActionForm>
                  </div>
                }
              />
              <Table caption={country.nameEn}>
                <thead>
                  <tr>
                    <Th>{t("label.city")}</Th>
                    <Th>{t("admin.destinations.slug")}</Th>
                    <Th>{t("admin.destinations.aliases")}</Th>
                    <Th>{t("label.status")}</Th>
                    <Th>{t("admin.common.actions")}</Th>
                  </tr>
                </thead>
                <tbody>
                  {country.cities.map((city) => (
                    <tr key={city.id}>
                      <Td>
                        {city.nameEn}
                        <span className="block text-xs text-muted">{city.nameTr}</span>
                      </Td>
                      <Td className="text-xs">{city.slug}</Td>
                      <Td className="text-xs text-muted">{city.aliases.join(", ") || "—"}</Td>
                      <Td>{city.isActive ? <Badge tone="success">{t("status.active")}</Badge> : <Badge tone="neutral">{t("admin.languages.inactive")}</Badge>}</Td>
                      <Td>
                        <ActionForm
                          action={toggleCityAction}
                          locale={locale}
                          submitLabel={city.isActive ? t("admin.destinations.deactivate") : t("admin.destinations.activate")}
                          submitVariant="secondary"
                          submitSize="sm"
                          hidden={{ cityId: city.id }}
                          className="space-y-0"
                        >
                          <span className="sr-only">{t("admin.destinations.deactivate")}</span>
                        </ActionForm>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
