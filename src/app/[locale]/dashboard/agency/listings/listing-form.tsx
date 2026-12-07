import type { City, Country, ExpertiseCategory, Language } from "@prisma/client";
import type { Dict, Locale } from "@/lib/i18n";
import { GUIDE_TYPE_KEYS } from "@/lib/status";
import { saveListingAction } from "@/lib/actions/listings";
import { ActionForm, Field } from "@/components/ui/form";
import { Alert, Checkbox, Input, Select, Textarea } from "@/components/ui/primitives";

type T = (key: keyof Dict, vars?: Record<string, string | number>) => string;

export type ListingDefaults = {
  id?: string;
  title?: string;
  cityId?: string;
  startDate?: string;
  endDate?: string;
  groupSize?: number;
  budgetEuro?: string;
  guideType?: string | null;
  description?: string;
  requirements?: string | null;
  applicationDeadline?: string;
  durationDays?: number;
  languageCodes?: string[];
  expertiseIds?: string[];
};

export function ListingForm({
  locale,
  t,
  cities,
  countries,
  languages,
  expertise,
  defaults = {},
  moderation,
}: {
  locale: Locale;
  t: T;
  cities: (City & { country: Country })[];
  countries: Country[];
  languages: Language[];
  expertise: ExpertiseCategory[];
  defaults?: ListingDefaults;
  moderation: boolean;
}) {
  const isEdit = Boolean(defaults.id);

  return (
    <ActionForm
      action={saveListingAction}
      locale={locale}
      submitLabel={isEdit ? t("action.saveChanges") : t("action.create")}
      hidden={defaults.id ? { id: defaults.id } : undefined}
    >
      {moderation ? (
        <Alert tone="info" title={t("status.pendingApproval")}>
          {t("agency.listings.form.moderationNote")}
        </Alert>
      ) : null}

      <Field label={t("agency.listings.form.titleField")} name="title" required>
        <Input
          id="title"
          name="title"
          required
          minLength={8}
          maxLength={160}
          defaultValue={defaults.title ?? ""}
          placeholder={t("agency.listings.form.titlePlaceholder")}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t("agency.listings.form.destination")}
          name="cityId"
          required
          hint={t("agency.listings.city")}
        >
          <Select id="cityId" name="cityId" required defaultValue={defaults.cityId ?? ""}>
            <option value="" disabled>
              {t("common.any")}
            </option>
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

        <Field label={t("agency.listings.form.group")} name="groupSize" required>
          <Input
            id="groupSize"
            name="groupSize"
            type="number"
            min={1}
            max={5000}
            required
            defaultValue={defaults.groupSize ?? 20}
          />
        </Field>
      </div>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold text-petrol-900">{t("agency.listings.form.dates")}</legend>
        <Field label={t("label.startDate")} name="startDate" required>
          <Input id="startDate" name="startDate" type="date" required defaultValue={defaults.startDate ?? ""} />
        </Field>
        <Field label={t("label.endDate")} name="endDate" required>
          <Input id="endDate" name="endDate" type="date" required defaultValue={defaults.endDate ?? ""} />
        </Field>
        <Field
          label={t("agency.listings.form.deadline")}
          name="applicationDeadline"
          required
          hint={t("agency.listings.applyDeadlineHelp")}
        >
          <Input
            id="applicationDeadline"
            name="applicationDeadline"
            type="date"
            required
            defaultValue={defaults.applicationDeadline ?? ""}
          />
        </Field>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("agency.listings.form.budget")} name="dailyBudgetEuro" required>
          <Input
            id="dailyBudgetEuro"
            name="dailyBudgetEuro"
            type="number"
            min={10}
            step="0.01"
            required
            defaultValue={defaults.budgetEuro ?? ""}
          />
        </Field>
        <Field label={t("agency.listings.form.guideType")} name="guideType">
          <Select id="guideType" name="guideType" defaultValue={defaults.guideType ?? ""}>
            <option value="">{t("home.search.anyType")}</option>
            {Object.entries(GUIDE_TYPE_KEYS).map(([value, key]) => (
              <option key={value} value={value}>
                {t(key)}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label={t("agency.listings.durationLabel")}
          name="durationDays"
          required
          hint={t("agency.listings.durationHelp")}
        >
          <Select id="durationDays" name="durationDays" defaultValue={String(defaults.durationDays ?? 14)}>
            <option value="7">{t("agency.listings.durationDays", { days: 7 })}</option>
            <option value="14">{t("agency.listings.durationDays", { days: 14 })}</option>
            <option value="30">{t("agency.listings.durationDays", { days: 30 })}</option>
          </Select>
        </Field>
      </div>

      <Field
        label={t("agency.listings.form.description")}
        name="description"
        required
        hint={t("agency.listings.form.descriptionHelp")}
      >
        <Textarea
          id="description"
          name="description"
          rows={6}
          required
          minLength={40}
          maxLength={5000}
          defaultValue={defaults.description ?? ""}
        />
      </Field>

      <Field label={t("agency.listings.form.requirements")} name="requirements">
        <Textarea
          id="requirements"
          name="requirements"
          rows={3}
          maxLength={3000}
          defaultValue={defaults.requirements ?? ""}
        />
      </Field>

      <Field
        label={t("agency.listings.form.languages")}
        name="languageCodes"
        required
        hint={t("agency.listings.requiredLangsHelp")}
      >
        <fieldset className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          <legend className="sr-only">{t("agency.listings.form.languages")}</legend>
          {languages.map((language) => (
            <label key={language.code} className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox
                name="languageCodes"
                value={language.code}
                defaultChecked={defaults.languageCodes?.includes(language.code)}
              />
              {language.nameNative}
            </label>
          ))}
        </fieldset>
      </Field>

      <Field label={t("agency.listings.form.expertise")} name="expertiseIds">
        <fieldset className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          <legend className="sr-only">{t("agency.listings.form.expertise")}</legend>
          {expertise.map((category) => (
            <label key={category.id} className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox
                name="expertiseIds"
                value={category.id}
                defaultChecked={defaults.expertiseIds?.includes(category.id)}
              />
              {locale === "tr" ? category.nameTr : category.nameEn}
            </label>
          ))}
        </fieldset>
      </Field>

      {!isEdit ? (
        <label className="flex items-start gap-2 rounded-lg border border-line bg-sand/60 px-4 py-3 text-sm text-slate-700">
          <Checkbox name="publishNow" defaultChecked className="mt-0.5" />
          <span>
            <span className="font-medium text-petrol-900">{t("agency.listings.publishNow")}</span>
            <span className="block text-xs text-muted">{t("agency.listings.publishNowHelp")}</span>
          </span>
        </label>
      ) : null}
    </ActionForm>
  );
}
