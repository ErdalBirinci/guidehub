import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { getSetting } from "@/lib/settings";
import { getCities, getCountries, getExpertiseCategories, getLanguages } from "@/lib/queries/reference";
import { toIsoDate } from "@/lib/dates";
import { centsToEuroString } from "@/lib/money";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, ButtonLink, Card } from "@/components/ui/primitives";
import { ListingForm } from "../../listing-form";

export default async function EditListingPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const ctx = await requireAgency(locale, "OPERATIONS");

  const listing = await prisma.jobListing.findFirst({
    where: { id, agencyId: ctx.agencyId, deletedAt: null },
    include: { languages: true, expertise: true },
  });
  if (!listing) notFound();

  const [cities, countries, languages, expertise, moderationSetting] = await Promise.all([
    getCities(),
    getCountries(),
    getLanguages(),
    getExpertiseCategories(),
    getSetting("listings.requireModeration"),
  ]);

  const editable = ["DRAFT", "PAUSED", "PENDING_APPROVAL"].includes(listing.status);

  return (
    <div className="space-y-6">
      <PageHeader title={t("agency.listings.edit")} description={listing.title}>
        <ButtonLink href={`/${locale}/dashboard/agency/listings/${listing.id}`} variant="outline">
          {t("agency.listings.backTo")}
        </ButtonLink>
      </PageHeader>

      {!editable ? (
        <Alert tone="warning" title={t("agency.listings.cannotEdit")}>
          <Link
            href={`/${locale}/dashboard/agency/listings/${listing.id}`}
            className="font-semibold underline"
          >
            {t("action.pause")}
          </Link>
        </Alert>
      ) : (
        <Card className="p-5 sm:p-6">
          <ListingForm
            locale={locale}
            t={t}
            cities={cities}
            countries={countries}
            languages={languages}
            expertise={expertise}
            moderation={env.listingModeration || Boolean(moderationSetting)}
            defaults={{
              id: listing.id,
              title: listing.title,
              cityId: listing.cityId,
              startDate: toIsoDate(listing.startDate),
              endDate: toIsoDate(listing.endDate),
              groupSize: listing.groupSize,
              budgetEuro: centsToEuroString(listing.dailyBudgetCents),
              guideType: listing.guideType,
              description: listing.description,
              requirements: listing.requirements,
              applicationDeadline: toIsoDate(listing.applicationDeadline),
              languageCodes: listing.languages.map((language) => language.languageCode),
              expertiseIds: listing.expertise.map((category) => category.categoryId),
            }}
          />
        </Card>
      )}
    </div>
  );
}
