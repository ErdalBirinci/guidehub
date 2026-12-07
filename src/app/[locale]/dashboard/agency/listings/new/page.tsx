import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { env } from "@/lib/env";
import { getSetting } from "@/lib/settings";
import { getCities, getCountries, getExpertiseCategories, getLanguages } from "@/lib/queries/reference";
import { PageHeader } from "@/components/layout/site-chrome";
import { Card } from "@/components/ui/primitives";
import { ListingForm } from "../listing-form";

export default async function NewListingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  await requireAgency(locale, "OPERATIONS");

  const [cities, countries, languages, expertise, moderationSetting] = await Promise.all([
    getCities(),
    getCountries(),
    getLanguages(),
    getExpertiseCategories(),
    getSetting("listings.requireModeration"),
  ]);

  const moderation = env.listingModeration || Boolean(moderationSetting);

  return (
    <div className="space-y-6">
      <PageHeader title={t("agency.listings.new")} description={t("agency.listings.form.title")} />
      <Card className="p-5 sm:p-6">
        <ListingForm
          locale={locale}
          t={t}
          cities={cities}
          countries={countries}
          languages={languages}
          expertise={expertise}
          moderation={moderation}
        />
      </Card>
    </div>
  );
}
