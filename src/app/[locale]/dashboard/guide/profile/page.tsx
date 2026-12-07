import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { getCities, getCountries, getExpertiseCategories, getLanguages } from "@/lib/queries/reference";
import { centsToEuroString, formatMoney } from "@/lib/money";
import { formatDate, formatDateRange } from "@/lib/dates";
import { statusLabel, GUIDE_TYPE_KEYS, PROFICIENCY_LABELS } from "@/lib/status";
import { cache } from "react";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Avatar, Badge, ButtonLink, Card, CardHeader, DefinitionList, Select, Textarea, Input, Checkbox } from "@/components/ui/primitives";
import { ActionForm, Field, Fieldset } from "@/components/ui/form";
import {
  publishProfileAction,
  saveClassificationStepAction,
  saveExperienceStepAction,
  saveExpertiseStepAction,
  saveLanguagesStepAction,
  savePersonalStepAction,
  savePricingStepAction,
  setProfileVisibilityAction,
} from "@/lib/actions/guide";
import type { Dict, Locale } from "@/lib/i18n";

const STEPS = [
  "personal",
  "classification",
  "languages",
  "expertise",
  "experience",
  "pricing",
  "availability",
  "verification",
  "review",
] as const;
type Step = (typeof STEPS)[number];

type T = (key: keyof Dict, vars?: Record<string, string | number>) => string;

function stepLabel(t: T, step: Step): string {
  const map: Record<Step, keyof Dict> = {
    personal: "guide.profile.step.personal",
    classification: "guide.profile.step.classification",
    languages: "guide.profile.step.languages",
    expertise: "guide.profile.step.expertise",
    experience: "guide.profile.step.experience",
    pricing: "guide.profile.step.pricing",
    availability: "guide.profile.step.availability",
    verification: "guide.profile.step.verification",
    review: "guide.profile.step.review",
  };
  return t(map[step]);
}

const getProfile = cache(async (guideProfileId: string) => {
  return prisma.guideProfile.findUniqueOrThrow({
    where: { id: guideProfileId },
    include: {
      user: { select: { phone: true } },
      baseCity: true,
      languages: { include: { language: true } },
      expertise: { include: { category: true } },
      destinations: { include: { city: { include: { country: true } } } },
      documents: { select: { id: true, type: true, status: true } },
      availability: { where: { endDate: { gte: new Date() } }, orderBy: { startDate: "asc" }, take: 8 },
      availabilityRules: { orderBy: { weekday: "asc" } },
    },
  });
});

export default async function GuideProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const user = await requireGuide(locale);
  const query = await searchParams;
  const rawStep = Array.isArray(query.step) ? query.step[0] : query.step;
  const step: Step = (STEPS as readonly string[]).includes(rawStep ?? "") ? (rawStep as Step) : "personal";
  const savedFlash = Array.isArray(query.saved) ? query.saved[0] : query.saved;

  const profile = await getProfile(user.guideProfileId);
  const [cities, countries, languages, categories] = await Promise.all([
    getCities(),
    getCountries(),
    getLanguages(),
    getExpertiseCategories(),
  ]);

  const requiredChecks = [
    Boolean(profile.headline),
    Boolean(profile.baseCityId && profile.guideType),
    profile.languages.length > 0,
    profile.expertise.length > 0,
    Boolean(profile.bio && profile.bio.length >= 60),
    Boolean(profile.dailyRateCents),
    true,
    profile.documents.length > 0,
  ];
  const doneSteps = new Set<Step>(STEPS.filter((_, index) => requiredChecks[index]));
  doneSteps.add("review");

  const completionParts = [
    Boolean(profile.headline),
    Boolean(profile.baseCityId && profile.guideType),
    profile.languages.length > 0,
    profile.expertise.length > 0,
    Boolean(profile.bio && profile.bio.length >= 60),
    Boolean(profile.dailyRateCents),
    Boolean(profile.photoFileId),
    profile.documents.length > 0,
  ];
  const completion = Math.round((completionParts.filter(Boolean).length / completionParts.length) * 100);

  const index = STEPS.indexOf(step);
  const previous = index > 0 ? STEPS[index - 1] : null;
  const next = index < STEPS.length - 1 ? STEPS[index + 1] : null;

  return (
    <>
      <PageHeader
        eyebrow={t("guide.profile.stepOf", { step: index + 1, total: STEPS.length })}
        title={t("guide.profile.title")}
        description={t("guide.profile.subtitle")}
      >
        {profile.isPublic ? (
          <ButtonLink href={`/${locale}/guides/${profile.id}`} variant="outline">
            {t("guide.profile.preview")}
          </ButtonLink>
        ) : null}
        <ButtonLink href={`/${locale}/dashboard/guide/verification`} variant="ghost">
          {t("guide.verification.title")}
        </ButtonLink>
      </PageHeader>

      {profile.demoData ? (
        <div className="mb-4">
          <Alert tone="warning">{t("guide.profile.demoData")}</Alert>
        </div>
      ) : null}

      {savedFlash === "1" ? (
        <div className="mb-4">
          <Alert tone="success">{t("guide.profile.saved")}</Alert>
        </div>
      ) : null}

      <nav aria-label={t("guide.profile.stepNav")} className="mb-5 overflow-x-auto">
        <ol className="flex min-w-max items-center gap-1.5">
          {STEPS.map((item, itemIndex) => {
            const active = item === step;
            return (
              <li key={item}>
                <Link
                  href={`/${locale}/dashboard/guide/profile?step=${item}`}
                  aria-current={active ? "step" : undefined}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                    active
                      ? "border-petrol-800 bg-petrol-800 text-white"
                      : doneSteps.has(item)
                        ? "border-line bg-white text-petrol-800 hover:border-petrol-300"
                        : "border-line bg-sand text-slate-600 hover:border-petrol-300"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[0.625rem] font-semibold ${
                      active ? "bg-white/20 text-white" : doneSteps.has(item) ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {doneSteps.has(item) && !active ? "✓" : itemIndex + 1}
                  </span>
                  {stepLabel(t, item)}
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-4">
          {step === "personal" ? (
            <PersonalStep locale={locale} t={t} profile={profile} />
          ) : step === "classification" ? (
            <ClassificationStep locale={locale} t={t} profile={profile} cities={cities} countries={countries} />
          ) : step === "languages" ? (
            <LanguagesStep locale={locale} t={t} profile={profile} languages={languages} />
          ) : step === "expertise" ? (
            <ExpertiseStep locale={locale} t={t} profile={profile} categories={categories} />
          ) : step === "experience" ? (
            <ExperienceStep locale={locale} t={t} profile={profile} cities={cities} countries={countries} />
          ) : step === "pricing" ? (
            <PricingStep locale={locale} t={t} profile={profile} />
          ) : step === "availability" ? (
            <AvailabilityStep locale={locale} t={t} profile={profile} />
          ) : step === "verification" ? (
            <VerificationStep locale={locale} t={t} profile={profile} />
          ) : (
            <ReviewStep locale={locale} t={t} profile={profile} />
          )}

          <div className="flex items-center justify-between gap-3">
            {previous ? (
              <Link
                href={`/${locale}/dashboard/guide/profile?step=${previous}`}
                className="rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-petrol-800 hover:bg-sand"
              >
                ← {t("action.back")}
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link
                href={`/${locale}/dashboard/guide/profile?step=${next}`}
                className="rounded-lg bg-petrol-800 px-4 py-2 text-sm font-semibold text-white hover:bg-petrol-700"
              >
                {t("action.continue")} →
              </Link>
            ) : null}
          </div>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader title={t("guide.profile.completion")} />
            <div className="p-5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted">{completion}%</span>
                {profile.isPublic ? (
                  <Badge tone="success">{t("status.published")}</Badge>
                ) : (
                  <Badge tone="warning">{t("guide.profile.notPublic")}</Badge>
                )}
              </div>
              <div
                className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sand"
                role="progressbar"
                aria-valuenow={completion}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t("guide.profile.completion")}
              >
                <div className="h-full rounded-full bg-turquoise-500" style={{ width: `${completion}%` }} />
              </div>
              <ul className="mt-4 space-y-2 text-xs">
                {completionParts.map((done, itemIndex) => (
                  <li key={itemIndex} className="flex items-center justify-between gap-2">
                    <span className={done ? "text-muted" : "text-slate-700"}>
                      {stepLabel(t, STEPS[itemIndex])}
                    </span>
                    <span aria-hidden="true" className={done ? "text-emerald-600" : "text-slate-300"}>
                      {done ? "✓" : "○"}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-muted">{t("guide.profile.requiredHint")}</p>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("guide.profile.verificationSummary")} />
            <div className="p-5">
              <Badge tone={statusLabel(t, profile.verificationStatus).tone}>
                {statusLabel(t, profile.verificationStatus).label}
              </Badge>
              <p className="mt-2 text-xs text-muted">
                {t("guide.profile.documentsUploaded", { count: profile.documents.length })}
              </p>
              <Link
                href={`/${locale}/dashboard/guide/verification`}
                className="mt-3 inline-block text-xs font-semibold text-petrol-700 underline underline-offset-2"
              >
                {t("guide.profile.manageVerification")}
              </Link>
            </div>
          </Card>
        </aside>
      </div>
    </>
  );
}

type ProfileData = Awaited<ReturnType<typeof getProfile>>;
type CityRow = Awaited<ReturnType<typeof getCities>>[number];
type CountryRow = Awaited<ReturnType<typeof getCountries>>[number];
type LanguageRow = Awaited<ReturnType<typeof getLanguages>>[number];
type CategoryRow = Awaited<ReturnType<typeof getExpertiseCategories>>[number];

function CityOptions({ cities, countries, locale }: { cities: CityRow[]; countries: CountryRow[]; locale: Locale }) {
  return (
    <>
      {countries.map((country) => {
        const list = cities.filter((city) => city.countryCode === country.code);
        if (list.length === 0) return null;
        return (
          <optgroup key={country.code} label={locale === "tr" ? country.nameTr : country.nameEn}>
            {list.map((city) => (
              <option key={city.id} value={city.id}>
                {locale === "tr" ? city.nameTr : city.nameEn}
              </option>
            ))}
          </optgroup>
        );
      })}
    </>
  );
}

function PersonalStep({ locale, t, profile }: { locale: Locale; t: T; profile: ProfileData }) {
  return (
    <Card>
      <CardHeader title={t("guide.profile.step.personal")} description={t("guide.profile.personalHelp")} />
      <div className="p-5">
        <div className="mb-5 flex items-center gap-4">
          <Avatar
            src={profile.photoFileId ? `/api/files/${profile.photoFileId}` : null}
            name={profile.displayName}
            size={64}
          />
          <div>
            <p className="text-sm font-medium text-petrol-900">{profile.displayName}</p>
            <p className="text-xs text-muted">{t("guide.profile.photoHelp")}</p>
          </div>
        </div>
        <ActionForm action={savePersonalStepAction} locale={locale} submitLabel={t("guide.profile.saveContinue")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("label.fullName")} name="displayName" required>
              <Input id="displayName" name="displayName" defaultValue={profile.displayName} required maxLength={120} autoComplete="name" />
            </Field>
            <Field label={t("label.phone")} name="phone" hint={t("guide.profile.personalHelp")}>
              <Input id="phone" name="phone" type="tel" defaultValue={profile.user.phone ?? ""} autoComplete="tel" />
            </Field>
          </div>
          <Field label={t("label.headline")} name="headline" hint={t("guide.profile.headlineHelp")}>
            <Input id="headline" name="headline" defaultValue={profile.headline ?? ""} maxLength={160} />
          </Field>
          <Field label={t("guide.profile.professionalTitle")} name="professionalTitle">
            <Input id="professionalTitle" name="professionalTitle" defaultValue={profile.professionalTitle ?? ""} maxLength={120} />
          </Field>
          <Field label={t("guide.profile.photoOptional")} name="photo" hint={t("guide.profile.photoHelp")}>
            <input
              id="photo"
              name="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-petrol-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-petrol-800"
            />
          </Field>
        </ActionForm>
      </div>
    </Card>
  );
}

function ClassificationStep({
  locale,
  t,
  profile,
  cities,
  countries,
}: {
  locale: Locale;
  t: T;
  profile: ProfileData;
  cities: CityRow[];
  countries: CountryRow[];
}) {
  return (
    <Card>
      <CardHeader
        title={t("guide.profile.step.classification")}
        description={t("guide.profile.classificationHelp")}
      />
      <div className="p-5">
        <ActionForm action={saveClassificationStepAction} locale={locale} submitLabel={t("guide.profile.saveContinue")}>
          <Field label={t("guide.profile.baseCity")} name="baseCityId" required>
            <Select id="baseCityId" name="baseCityId" defaultValue={profile.baseCityId ?? ""} required>
              <option value="">—</option>
              <CityOptions cities={cities} countries={countries} locale={locale} />
            </Select>
          </Field>
          <Field label={t("guide.profile.guideType")} name="guideType" required>
            <Select id="guideType" name="guideType" defaultValue={profile.guideType ?? ""} required>
              <option value="">—</option>
              {Object.entries(GUIDE_TYPE_KEYS).map(([value, key]) => (
                <option key={value} value={value}>
                  {t(key)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("guide.profile.maxGroup")} name="maxGroupSize" hint={t("guide.profile.experienceHelp")}>
            <Input
              id="maxGroupSize"
              name="maxGroupSize"
              type="number"
              min={1}
              max={500}
              defaultValue={profile.maxGroupSize ?? ""}
            />
          </Field>
        </ActionForm>
      </div>
    </Card>
  );
}

function LanguagesStep({
  locale,
  t,
  profile,
  languages,
}: {
  locale: Locale;
  t: T;
  profile: ProfileData;
  languages: LanguageRow[];
}) {
  const selected = new Map(profile.languages.map((row) => [row.languageCode, row.proficiency]));
  return (
    <Card>
      <CardHeader title={t("guide.profile.step.languages")} description={t("guide.profile.languagesHelp")} />
      <div className="p-5">
        <ActionForm action={saveLanguagesStepAction} locale={locale} submitLabel={t("guide.profile.saveContinue")}>
          <fieldset>
            <legend className="sr-only">{t("label.languages")}</legend>
            <ul className="divide-y divide-line rounded-lg border border-line">
              {languages.map((language) => (
                <li key={language.code} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <label htmlFor={`lang-${language.code}`} className="flex cursor-pointer items-center gap-3 text-sm font-medium text-petrol-900">
                    <Checkbox
                      id={`lang-${language.code}`}
                      name="languageCodes"
                      value={language.code}
                      defaultChecked={selected.has(language.code)}
                    />
                    <span>{language.nameNative}</span>
                    <span className="text-xs font-normal text-muted">
                      {locale === "tr" ? language.nameTr : language.nameEn}
                    </span>
                  </label>
                  <Select
                    name={`proficiency_${language.code}`}
                    aria-label={`${language.nameNative} — ${t("label.language")}`}
                    defaultValue={selected.get(language.code) ?? "PROFESSIONAL"}
                    className="!w-auto min-w-40"
                  >
                    {Object.entries(PROFICIENCY_LABELS).map(([value, labels]) => (
                      <option key={value} value={value}>
                        {locale === "tr" ? labels.tr : labels.en}
                      </option>
                    ))}
                  </Select>
                </li>
              ))}
            </ul>
          </fieldset>
          <p className="text-xs text-muted">{t("guide.profile.languagesHelp")}</p>
        </ActionForm>
      </div>
    </Card>
  );
}

function ExpertiseStep({
  locale,
  t,
  profile,
  categories,
}: {
  locale: Locale;
  t: T;
  profile: ProfileData;
  categories: CategoryRow[];
}) {
  const selected = new Set(profile.expertise.map((row) => row.categoryId));
  return (
    <Card>
      <CardHeader title={t("guide.profile.step.expertise")} description={t("guide.profile.expertiseHelp")} />
      <div className="p-5">
        <ActionForm action={saveExpertiseStepAction} locale={locale} submitLabel={t("guide.profile.saveContinue")}>
          <fieldset>
            <legend className="sr-only">{t("label.expertise")}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {categories.map((category) => (
                <label
                  key={category.id}
                  htmlFor={`cat-${category.id}`}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-line px-4 py-3 text-sm hover:border-petrol-300"
                >
                  <Checkbox
                    id={`cat-${category.id}`}
                    name="categoryIds"
                    value={category.id}
                    defaultChecked={selected.has(category.id)}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block font-medium text-petrol-900">
                      {locale === "tr" ? category.nameTr : category.nameEn}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-xs text-muted">{t("guide.profile.specializations")}</p>
        </ActionForm>
      </div>
    </Card>
  );
}

function ExperienceStep({
  locale,
  t,
  profile,
  cities,
  countries,
}: {
  locale: Locale;
  t: T;
  profile: ProfileData;
  cities: CityRow[];
  countries: CountryRow[];
}) {
  const selectedCities = new Set(profile.destinations.map((row) => row.cityId));
  return (
    <Card>
      <CardHeader title={t("guide.profile.step.experience")} description={t("guide.profile.experienceHelp")} />
      <div className="p-5">
        <ActionForm action={saveExperienceStepAction} locale={locale} submitLabel={t("guide.profile.saveContinue")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("guide.profile.yearsExperience")} name="yearsExperience" required>
              <Input
                id="yearsExperience"
                name="yearsExperience"
                type="number"
                min={0}
                max={70}
                defaultValue={profile.yearsExperience ?? ""}
                required
              />
            </Field>
            <Field label={t("guide.profile.maxGroup")} name="maxGroupSize">
              <Input
                id="maxGroupSize"
                name="maxGroupSize"
                type="number"
                min={1}
                max={500}
                defaultValue={profile.maxGroupSize ?? ""}
              />
            </Field>
          </div>
          <Field label={t("label.bio")} name="bio" hint={t("guide.profile.bioHelp")} required>
            <Textarea id="bio" name="bio" rows={8} defaultValue={profile.bio ?? ""} maxLength={4000} required />
          </Field>
          <Field label={t("guide.profile.cvOptional")} name="cv" hint={t("guide.profile.cvHelp")}>
            <input
              id="cv"
              name="cv"
              type="file"
              accept="application/pdf"
              className="block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-petrol-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-petrol-800"
            />
          </Field>
          {profile.cvFileId ? (
            <p className="text-xs text-muted">
              {t("guide.profile.cvCurrent")}:{" "}
              <a href={`/api/files/${profile.cvFileId}`} className="font-medium text-petrol-700 underline underline-offset-2">
                {t("guide.verification.openFile")}
              </a>
            </p>
          ) : null}
          <Fieldset legend={t("guide.profile.destinations")} description={t("guide.profile.destinationsHelp")}>
            <div className="max-h-72 overflow-y-auto pr-1">
              {countries.map((country) => {
                const list = cities.filter((city) => city.countryCode === country.code);
                if (list.length === 0) return null;
                return (
                  <div key={country.code} className="mb-3">
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                      {locale === "tr" ? country.nameTr : country.nameEn}
                    </p>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {list.map((city) => (
                        <label
                          key={city.id}
                          htmlFor={`city-${city.id}`}
                          className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-sand"
                        >
                          <Checkbox
                            id={`city-${city.id}`}
                            name="cityIds"
                            value={city.id}
                            defaultChecked={selectedCities.has(city.id)}
                          />
                          {locale === "tr" ? city.nameTr : city.nameEn}
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Fieldset>
        </ActionForm>
      </div>
    </Card>
  );
}

function PricingStep({ locale, t, profile }: { locale: Locale; t: T; profile: ProfileData }) {
  return (
    <Card>
      <CardHeader title={t("guide.profile.step.pricing")} description={t("guide.profile.pricingHelp")} />
      <div className="p-5">
        <ActionForm action={savePricingStepAction} locale={locale} submitLabel={t("guide.profile.saveContinue")}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={`${t("label.dailyRate")} (EUR)`} name="dailyRate" required>
              <Input
                id="dailyRate"
                name="dailyRate"
                inputMode="decimal"
                defaultValue={profile.dailyRateCents ? centsToEuroString(profile.dailyRateCents) : ""}
                required
              />
            </Field>
            <Field label={`${t("label.halfDayRate")} (EUR)`} name="halfDayRate">
              <Input
                id="halfDayRate"
                name="halfDayRate"
                inputMode="decimal"
                defaultValue={profile.halfDayRateCents ? centsToEuroString(profile.halfDayRateCents) : ""}
              />
            </Field>
            <Field label={`${t("label.hourlyRate")} (EUR)`} name="hourlyRate">
              <Input
                id="hourlyRate"
                name="hourlyRate"
                inputMode="decimal"
                defaultValue={profile.hourlyRateCents ? centsToEuroString(profile.hourlyRateCents) : ""}
              />
            </Field>
          </div>
          <Alert tone="info">{t("guide.profile.ratesNote")}</Alert>
          <p className="text-xs text-muted">{t("guide.profile.pricingHelp")}</p>
        </ActionForm>
      </div>
    </Card>
  );
}

function AvailabilityStep({ locale, t, profile }: { locale: Locale; t: T; profile: ProfileData }) {
  return (
    <Card>
      <CardHeader
        title={t("guide.profile.step.availability")}
        description={t("guide.profile.availabilityHelp")}
        action={
          <ButtonLink href={`/${locale}/dashboard/guide/availability`} variant="outline" size="sm">
            {t("guide.profile.manageAvailability")}
          </ButtonLink>
        }
      />
      <div className="space-y-5 p-5">
        <div>
          <h3 className="text-sm font-semibold text-petrol-900">{t("guide.availability.rules")}</h3>
          {profile.availabilityRules.length === 0 ? (
            <p className="mt-1 text-sm text-muted">{t("guide.availability.noRules")}</p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {profile.availabilityRules.map((rule) => (
                <li key={rule.id}>
                  <Badge tone={rule.type === "AVAILABLE" ? "success" : "neutral"}>
                    {t(`guide.weekday.${rule.weekday}` as never)}:{" "}
                    {rule.type === "AVAILABLE" ? t("label.available") : t("label.unavailable")}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="text-sm font-semibold text-petrol-900">{t("guide.profile.nextBlocks")}</h3>
          {profile.availability.length === 0 ? (
            <p className="mt-1 text-sm text-muted">{t("guide.profile.noBlocks")}</p>
          ) : (
            <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
              {profile.availability.map((block) => (
                <li key={block.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                  <span className="text-slate-700">{formatDateRange(block.startDate, block.endDate, locale)}</span>
                  <Badge tone={block.type === "AVAILABLE" ? "success" : "neutral"}>
                    {block.type === "AVAILABLE" ? t("label.available") : t("label.unavailable")}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-muted">{t("guide.availability.confirmedNotice")}</p>
        </div>
      </div>
    </Card>
  );
}

function VerificationStep({ locale, t, profile }: { locale: Locale; t: T; profile: ProfileData }) {
  const status = statusLabel(t, profile.verificationStatus);
  return (
    <Card>
      <CardHeader title={t("guide.profile.step.verification")} description={t("guide.profile.verificationHelp")} />
      <div className="space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={status.tone}>{status.label}</Badge>
          {profile.verifiedAt ? (
            <span className="text-xs text-muted">
              {t("label.approved")} · {formatDate(profile.verifiedAt, locale)}
            </span>
          ) : null}
        </div>
        <p className="text-sm text-muted">{t("guide.verification.badgeNote")}</p>
        <DefinitionList
          items={[
            {
              label: t("guide.verification.documents"),
              value: t("guide.profile.documentsUploaded", { count: profile.documents.length }),
            },
            {
              label: t("guide.verification.badges"),
              value:
                profile.badges.length > 0
                  ? profile.badges.map((badge) => badge.replaceAll("_", " ").toLowerCase()).join(", ")
                  : t("label.none"),
            },
          ]}
        />
        <Alert tone="info">{t("guide.verification.privateNotice")}</Alert>
        <ButtonLink href={`/${locale}/dashboard/guide/verification`} variant="secondary">
          {t("guide.profile.manageVerification")}
        </ButtonLink>
      </div>
    </Card>
  );
}

function ReviewStep({ locale, t, profile }: { locale: Locale; t: T; profile: ProfileData }) {
  const missing: string[] = [];
  if (!profile.headline) missing.push(t("guide.profile.identity"));
  if (!profile.baseCityId) missing.push(t("guide.profile.baseCity"));
  if (!profile.guideType) missing.push(t("guide.profile.guideType"));
  if (profile.languages.length === 0) missing.push(t("guide.profile.step.languages"));
  if (profile.expertise.length === 0) missing.push(t("guide.profile.step.expertise"));
  if (!profile.bio || profile.bio.length < 60) missing.push(t("label.bio"));
  if (!profile.dailyRateCents) missing.push(t("guide.profile.step.pricing"));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title={t("guide.profile.reviewTitle")} description={t("guide.profile.reviewHelp")} />
        <div className="grid gap-5 p-5 sm:grid-cols-[auto_minmax(0,1fr)]">
          <Avatar
            src={profile.photoFileId ? `/api/files/${profile.photoFileId}` : null}
            name={profile.displayName}
            size={72}
          />
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold text-petrol-900">{profile.displayName}</h3>
              {profile.verificationStatus === "APPROVED" ? (
                <Badge tone="success">{t("label.verified")}</Badge>
              ) : null}
            </div>
            <p className="text-sm text-slate-700">{profile.headline ?? t("label.none")}</p>
            <p className="text-xs text-muted">
              {profile.baseCity ? profile.baseCity.nameEn : "—"}
              {profile.guideType ? ` · ${t(GUIDE_TYPE_KEYS[profile.guideType])}` : ""}
              {profile.yearsExperience ? ` · ${profile.yearsExperience} ${t("label.experienceYears").toLowerCase()}` : ""}
            </p>
            <p className="text-sm font-semibold text-petrol-900">
              {profile.dailyRateCents ? `${formatMoney(profile.dailyRateCents, locale)} / ${t("label.day")}` : t("search.noRate")}
            </p>
            <p className="line-clamp-4 text-sm leading-relaxed text-muted">{profile.bio ?? t("label.none")}</p>
            <div className="flex flex-wrap gap-1">
              {profile.languages.map((row) => (
                <Badge key={row.id} tone="petrol">
                  {row.language.nameNative}
                </Badge>
              ))}
              {profile.expertise.map((row) => (
                <Badge key={row.id} tone="neutral">
                  {locale === "tr" ? row.category.nameTr : row.category.nameEn}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {missing.length > 0 ? (
        <Alert tone="warning" title={t("guide.profile.missing")}>
          {t("guide.profile.reviewMissing", { fields: missing.join(", ") })}
        </Alert>
      ) : null}

      <Card>
        <CardHeader title={t("guide.profile.visibility")} description={t("guide.profile.publishHelp")} />
        <div className="space-y-5 p-5">
          <ActionForm
            action={setProfileVisibilityAction}
            locale={locale}
            submitLabel={t("action.saveChanges")}
            submitVariant="secondary"
            hidden={{ visible: profile.isPublic ? "0" : "1" }}
            description={profile.isPublic ? t("guide.profile.visibleNow") : t("guide.profile.hiddenNow")}
          >
            <p className="text-xs text-muted">{t("guide.profile.visibilityHelp")}</p>
          </ActionForm>

          <div className="border-t border-line pt-5">
            <ActionForm action={publishProfileAction} locale={locale} submitLabel={t("guide.profile.publish")}>
              <p className="text-sm text-muted">{t("guide.profile.publishHelp")}</p>
            </ActionForm>
          </div>
        </div>
      </Card>
    </div>
  );
}
