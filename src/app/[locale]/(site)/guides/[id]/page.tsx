import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { getPublicGuide, getGuideRatings } from "@/lib/queries/guides";
import { getCurrentUser } from "@/lib/auth/session";
import { getAgencyMembership } from "@/lib/auth/guards";
import { formatDate, formatDateRange } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { PROFICIENCY_LABELS, GUIDE_TYPE_KEYS } from "@/lib/status";
import { Avatar, Badge, ButtonLink, Card, DefinitionList, Stars } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { Textarea } from "@/components/ui/primitives";
import { startConversationAction } from "@/lib/actions/collaboration";
import { env } from "@/lib/env";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale)) return { title: "Guide not found" };
  const guide = await getPublicGuide(id, locale);
  if (!guide) return { title: "Guide not found" };

  const city = guide.guide.baseCity
    ? locale === "tr"
      ? guide.guide.baseCity.nameTr
      : guide.guide.baseCity.nameEn
    : "Guide";

  return {
    title: `${guide.guide.displayName} — ${city}`,
    description: guide.guide.headline ?? undefined,
    alternates: {
      canonical: `/${locale}/guides/${id}`,
      languages: {
        en: `/en/guides/${id}`,
        tr: `/tr/guides/${id}`,
        "x-default": `/en/guides/${id}`,
      },
    },
  };
}

export default async function PublicGuideProfilePage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const data = await getPublicGuide(id, locale);
  if (!data) notFound();

  const { guide, rating, completed } = data;
  const user = await getCurrentUser();
  const membership =
    user && user.role === "AGENCY" ? await getAgencyMembership(user.id) : null;

  const approvedDocuments = guide.documents.filter((document) => document.status === "APPROVED");
  const documentTypeLabel: Record<string, string> = {
    GUIDE_LICENSE: locale === "tr" ? "Rehber lisansı" : "Guide licence",
    PROFESSIONAL_ID: locale === "tr" ? "Mesleki kimlik" : "Professional ID",
    CERTIFICATE: locale === "tr" ? "Sertifika" : "Certificate",
    EXPERIENCE_LETTER: locale === "tr" ? "Deneyim belgesi" : "Experience letter",
    INSURANCE: locale === "tr" ? "Sigorta" : "Insurance",
    OTHER: locale === "tr" ? "Diğer" : "Other",
  };

  const now = new Date();
  const upcomingAvailability = guide.availability
    .filter((block) => block.type === "AVAILABLE" && block.endDate >= now)
    .slice(0, 3);
  const unavailable = guide.availability
    .filter((block) => block.type === "UNAVAILABLE" && block.endDate >= now)
    .slice(0, 3);

  const ratingRows = [
    { label: t("guide.reviews.professionalism"), key: "professionalism" as const },
    { label: t("guide.reviews.punctuality"), key: "punctuality" as const },
    { label: t("guide.reviews.communication"), key: "communication" as const },
    { label: t("guide.reviews.language"), key: "languageSkill" as const },
    { label: t("guide.reviews.knowledge"), key: "localKnowledge" as const },
  ];

  const averages = new Map<string, number>();
  for (const row of ratingRows) {
    const values = guide.reviews.map((review) => review[row.key]);
    averages.set(row.key, values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);
  }

  const cityName = guide.baseCity
    ? locale === "tr"
      ? guide.baseCity.nameTr
      : guide.baseCity.nameEn
    : null;
  const countryName = guide.baseCity
    ? locale === "tr"
      ? guide.baseCity.country.nameTr
      : guide.baseCity.country.nameEn
    : null;
  const profileUrl = `${env.appUrl}/${locale}/guides/${guide.id}`;
  const personId = `${profileUrl}#person`;
  const description = guide.headline ?? guide.bio?.slice(0, 500) ?? undefined;
  const areaServed = [
    ...new Set(
      [
        cityName,
        countryName,
        ...guide.destinations.map((destination) =>
          locale === "tr" ? destination.city.nameTr : destination.city.nameEn,
        ),
      ].filter((value): value is string => Boolean(value)),
    ),
  ];
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        "@id": personId,
        name: guide.displayName,
        url: profileUrl,
        ...(description ? { description } : {}),
        ...(guide.professionalTitle ? { jobTitle: guide.professionalTitle } : {}),
        ...(guide.baseCity
          ? {
              address: {
                "@type": "PostalAddress",
                addressLocality: cityName,
                addressCountry: guide.baseCity.countryCode,
              },
            }
          : {}),
        ...(guide.languages.length
          ? { knowsLanguage: guide.languages.map((language) => language.language.nameEn) }
          : {}),
        ...(guide.photoFileId ? { image: `${env.appUrl}/api/files/${guide.photoFileId}` } : {}),
      },
      {
        "@type": "Service",
        name: guide.headline ?? guide.displayName,
        ...(description ? { description } : {}),
        provider: { "@id": personId },
        ...(areaServed.length ? { areaServed } : {}),
        ...(guide.dailyRateCents !== null
          ? {
              offers: {
                "@type": "Offer",
                price: (guide.dailyRateCents / 100).toFixed(2),
                priceCurrency: guide.currency,
                url: profileUrl,
              },
            }
          : {}),
      },
    ],
  }).replace(/</g, "\\u003c");

  return (
    <div className="bg-sand/50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <div className="border-b border-line bg-white">
        <div className="container-page py-8">
          <nav aria-label="Breadcrumb" className="mb-4 text-xs text-muted">
            <Link href={`/${locale}/guides`} className="hover:underline">
              {t("nav.findGuides")}
            </Link>
            <span aria-hidden="true" className="mx-1.5">
              /
            </span>
            <span>{guide.displayName}</span>
          </nav>

          <div className="flex flex-wrap items-start gap-5">
            <Avatar src={guide.photoFileId ? `/api/files/${guide.photoFileId}` : null} name={guide.displayName} size={96} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold text-petrol-900 sm:text-3xl">{guide.displayName}</h1>
                {guide.verificationStatus === "APPROVED" ? (
                  <Badge tone="success">✓ {t("label.verified")}</Badge>
                ) : guide.verificationStatus === "PENDING" ? (
                  <Badge tone="warning">{t("status.pendingReview")}</Badge>
                ) : null}
                {guide.demoData ? <Badge tone="neutral">{t("common.demo")}</Badge> : null}
              </div>
              <p className="mt-1 text-base text-slate-700">{guide.headline}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                <span>
                  {guide.baseCity ? (locale === "tr" ? guide.baseCity.nameTr : guide.baseCity.nameEn) : "—"}
                  {guide.baseCity ? `, ${locale === "tr" ? guide.baseCity.country.nameTr : guide.baseCity.country.nameEn}` : ""}
                </span>
                {guide.guideType ? <span>{t(GUIDE_TYPE_KEYS[guide.guideType])}</span> : null}
                <Stars rating={rating.average} count={rating.count} size="md" />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {guide.badges.map((badge) => (
                  <Badge key={badge} tone="petrol">
                    {badge.replaceAll("_", " ")}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="container-page grid gap-6 py-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-petrol-900">{t("profile.about")}</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">{guide.bio ?? "—"}</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <DefinitionList
                items={[
                  { label: t("profile.experience"), value: guide.yearsExperience ? `${guide.yearsExperience} ${t("label.days")}`.replace(t("label.days"), locale === "tr" ? "yıl" : "years") : "—" },
                  { label: t("guide.profile.maxGroup"), value: guide.maxGroupSize ?? "—" },
                  { label: t("profile.memberSince"), value: formatDate(guide.user.createdAt, locale) },
                ]}
              />
              <DefinitionList
                items={[
                  { label: t("profile.completedAssignments"), value: completed },
                  { label: t("profile.reviews"), value: rating.count },
                  {
                    label: t("profile.nextAvailable"),
                    value: upcomingAvailability[0]
                      ? formatDateRange(upcomingAvailability[0].startDate, upcomingAvailability[0].endDate, locale)
                      : unavailable[0]
                        ? t("profile.noAvailability")
                        : t("profile.noAvailability"),
                  },
                ]}
              />
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-petrol-900">{t("profile.languages")}</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {guide.languages.map((entry) => (
                <li key={entry.id} className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm">
                  <span className="font-medium text-petrol-900">{entry.language.nameNative}</span>
                  <span className="ml-1.5 text-xs text-muted">
                    {PROFICIENCY_LABELS[entry.proficiency]?.[locale === "tr" ? "tr" : "en"]}
                  </span>
                </li>
              ))}
            </ul>

            <h2 className="mt-6 text-lg font-semibold text-petrol-900">{t("profile.expertise")}</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {guide.expertise.map((entry) => (
                <li key={entry.id} className="rounded-full bg-petrol-50 px-3 py-1 text-xs font-medium text-petrol-800">
                  {locale === "tr" ? entry.category.nameTr : entry.category.nameEn}
                </li>
              ))}
            </ul>

            <h2 className="mt-6 text-lg font-semibold text-petrol-900">{t("profile.destinations")}</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {guide.destinations.map((entry) => (
                <li key={entry.id} className="rounded-lg border border-line px-3 py-1.5 text-sm">
                  <Link href={`/${locale}/guides?city=${entry.cityId}`} className="hover:underline">
                    {locale === "tr" ? entry.city.nameTr : entry.city.nameEn}
                  </Link>
                  <span className="ml-1 text-xs text-muted">
                    {locale === "tr" ? entry.city.country.nameTr : entry.city.country.nameEn}
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-petrol-900">{t("profile.credentials")}</h2>
            <p className="mt-1 text-xs text-muted">{t("home.trust.item3.body")}</p>
            {approvedDocuments.length === 0 ? (
              <p className="mt-3 rounded-lg border border-dashed border-line bg-sand/60 px-4 py-3 text-sm text-muted">
                {t("profile.credentialsNone")}
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {approvedDocuments.map((document, index) => (
                  <li key={`${document.type}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <span className="font-medium text-petrol-900">{documentTypeLabel[document.type] ?? document.type}</span>
                    <span className="flex items-center gap-3 text-xs text-muted">
                      {document.expiresAt ? (
                        <span>
                          {t("guide.verification.expiresAt")}: {formatDate(document.expiresAt, locale)}
                        </span>
                      ) : null}
                      <Badge tone="success">✓ {t("profile.credentialsVerified")}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-petrol-900">{t("profile.reviews")}</h2>
              <Stars rating={rating.average} count={rating.count} />
            </div>
            {guide.reviews.length === 0 ? (
              <p className="mt-3 text-sm text-muted">{t("profile.noReviews")}</p>
            ) : (
              <>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {ratingRows.map((row) => (
                    <div key={row.key} className="flex items-center gap-2 text-xs text-muted">
                      <span className="w-40 shrink-0">{row.label}</span>
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <span
                          className="block h-full rounded-full bg-turquoise-500"
                          style={{ width: `${((averages.get(row.key) ?? 0) / 5) * 100}%` }}
                        />
                      </span>
                      <span className="w-8 text-right font-medium text-petrol-900">
                        {(averages.get(row.key) ?? 0).toFixed(1)}
                      </span>
                    </div>
                  ))}
                </div>
                <ul className="mt-5 space-y-4">
                  {guide.reviews.map((review) => (
                    <li key={review.id} className="rounded-lg border border-line bg-sand/40 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-petrol-900">{review.agency?.name}</span>
                        <Stars rating={review.overall} />
                      </div>
                      {review.comment ? <p className="mt-2 text-sm leading-relaxed text-slate-700">{review.comment}</p> : null}
                      <p className="mt-2 text-[0.6875rem] text-muted">{formatDate(review.createdAt, locale)}</p>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-petrol-900">{t("profile.availability")}</h2>
            <p className="mt-1 text-xs text-muted">{t("guide.availability.defaultState")}</p>
            <div className="mt-3 space-y-2">
              {upcomingAvailability.map((block) => (
                <p key={block.id} className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                  <span>{formatDateRange(block.startDate, block.endDate, locale)}</span>
                  <span className="text-xs font-medium">{t("label.available")}</span>
                </p>
              ))}
              {unavailable.map((block) => (
                <p key={block.id} className="flex items-center justify-between rounded-lg border border-line bg-white px-3 py-2 text-sm text-slate-600">
                  <span>{formatDateRange(block.startDate, block.endDate, locale)}</span>
                  <span className="text-xs font-medium">{t("label.unavailable")}</span>
                </p>
              ))}
              {upcomingAvailability.length === 0 && unavailable.length === 0 ? (
                <p className="text-sm text-muted">{t("profile.noAvailability")}</p>
              ) : null}
            </div>
          </Card>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20">
          <Card className="p-5">
            <p className="text-xs uppercase tracking-wide text-muted">{t("profile.rate")}</p>
            <p className="mt-1 text-2xl font-semibold text-petrol-900">
              {guide.dailyRateCents ? formatMoney(guide.dailyRateCents, locale) : t("search.noRate")}
              {guide.dailyRateCents ? <span className="ml-1 text-sm font-normal text-muted">/ {t("label.day")}</span> : null}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted">{t("profile.rateNote")}</p>

            <div className="mt-4 border-t border-line pt-4">
              {membership ? (
                <ActionForm
                  action={startConversationAction}
                  locale={locale}
                  submitLabel={t("profile.contact")}
                  hidden={{ guideProfileId: guide.id }}
                >
                  <Field label={t("label.message")} name="body" required hint={t("profile.contactAgencyOnly")}>
                    <Textarea id="body" name="body" rows={4} required minLength={10} placeholder={t("home.agencies.body")} />
                  </Field>
                </ActionForm>
              ) : (
                <>
                  <p className="text-sm text-muted">{t("profile.contactAgencyOnly")}</p>
                  <div className="mt-3 flex flex-col gap-2">
                    <ButtonLink href={`/${locale}/login?next=/${locale}/guides/${guide.id}`} variant="primary" size="md">
                      {t("profile.loginToContact")}
                    </ButtonLink>
                    <ButtonLink href={`/${locale}/register/agency`} variant="outline" size="md">
                      {t("nav.joinAsAgency")}
                    </ButtonLink>
                  </div>
                </>
              )}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-petrol-900">{t("profile.badges")}</h2>
            <ul className="mt-2 space-y-1.5 text-xs text-muted">
              <li className="flex items-center gap-2">
                <Badge tone={guide.verificationStatus === "APPROVED" ? "success" : "neutral"}>
                  {guide.verificationStatus === "APPROVED" ? "✓" : "·"}
                </Badge>
                {t("profile.credentialsVerified")}
              </li>
              <li className="flex items-center gap-2">
                <Badge tone={guide.badges.includes("LICENSED_GUIDE") ? "success" : "neutral"}>
                  {guide.badges.includes("LICENSED_GUIDE") ? "✓" : "·"}
                </Badge>
                {t("search.guideType.licensed")}
              </li>
              <li className="flex items-center gap-2">
                <Badge tone={guide.badges.includes("LOCAL_EXPERT") ? "success" : "neutral"}>
                  {guide.badges.includes("LOCAL_EXPERT") ? "✓" : "·"}
                </Badge>
                {t("search.guideType.expert")}
              </li>
              <li className="flex items-center gap-2">
                <Badge tone={guide.badges.includes("TOUR_LEADER") ? "success" : "neutral"}>
                  {guide.badges.includes("TOUR_LEADER") ? "✓" : "·"}
                </Badge>
                {t("search.guideType.tourLeader")}
              </li>
            </ul>
            <p className="mt-3 text-[0.6875rem] leading-relaxed text-muted">{t("profile.demoProfile")}</p>
          </Card>
        </aside>
      </div>
    </div>
  );
}
