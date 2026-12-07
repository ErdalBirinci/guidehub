import Link from "next/link";
import type { Dict } from "@/lib/i18n";
import { Checkbox, Input, Select } from "@/components/ui/primitives";
import { GUIDE_TYPE_KEYS } from "@/lib/status";

type T = (key: keyof Dict, vars?: Record<string, string | number>) => string;

type FilterData = {
  countries: { code: string; nameEn: string; nameTr: string }[];
  cities: { id: string; nameEn: string; nameTr: string; countryCode: string }[];
  languages: { code: string; nameNative: string }[];
  expertise: { id: string; nameEn: string; nameTr: string }[];
};

export function SearchFilters({
  locale,
  t,
  data,
  selected,
  action,
  resetHref,
}: {
  locale: string;
  t: T;
  data: FilterData;
  selected: {
    country?: string;
    city?: string;
    languages: string[];
    expertise: string[];
    startDate?: string;
    endDate?: string;
    budget?: number;
    guideType?: string;
    minRating?: number;
    verifiedOnly: boolean;
    availableOnly: boolean;
    sort?: string;
    q?: string;
  };
  action: string;
  resetHref: string;
}) {
  return (
    <form action={action} method="get" className="space-y-5 rounded-xl border border-line bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-petrol-900">{t("search.filters.title")}</h2>
        <Link href={resetHref} className="text-xs font-medium text-petrol-600 hover:underline">
          {t("action.resetFilters")}
        </Link>
      </div>

      <div>
        <label htmlFor="q" className="mb-1.5 block text-xs font-semibold text-petrol-900">
          {t("action.search")}
        </label>
        <Input id="q" name="q" defaultValue={selected.q ?? ""} placeholder={t("home.search.destinationPlaceholder")} />
      </div>

      <div>
        <label htmlFor="country" className="mb-1.5 block text-xs font-semibold text-petrol-900">
          {t("search.filters.country")}
        </label>
        <Select id="country" name="country" defaultValue={selected.country ?? ""}>
          <option value="">{t("common.any")}</option>
          {data.countries.map((country) => (
            <option key={country.code} value={country.code}>
              {locale === "tr" ? country.nameTr : country.nameEn}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <label htmlFor="city" className="mb-1.5 block text-xs font-semibold text-petrol-900">
          {t("search.filters.city")}
        </label>
        <Select id="city" name="city" defaultValue={selected.city ?? ""}>
          <option value="">{t("home.search.anyDestination")}</option>
          {data.countries.map((country) => {
            const cities = data.cities.filter((city) => city.countryCode === country.code);
            if (cities.length === 0) return null;
            return (
              <optgroup key={country.code} label={locale === "tr" ? country.nameTr : country.nameEn}>
                {cities.map((city) => (
                  <option key={city.id} value={city.id}>
                    {locale === "tr" ? city.nameTr : city.nameEn}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </Select>
      </div>

      <fieldset>
        <legend className="mb-2 text-xs font-semibold text-petrol-900">{t("search.filters.language")}</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {data.languages.map((language) => (
            <label key={language.code} className="flex items-center gap-2 text-xs text-slate-700">
              <Checkbox name="languages" value={language.code} defaultChecked={selected.languages.includes(language.code)} />
              {language.nameNative}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-xs font-semibold text-petrol-900">{t("search.filters.expertise")}</legend>
        <div className="space-y-1.5">
          {data.expertise.map((category) => (
            <label key={category.id} className="flex items-center gap-2 text-xs text-slate-700">
              <Checkbox name="expertise" value={category.id} defaultChecked={selected.expertise.includes(category.id)} />
              {locale === "tr" ? category.nameTr : category.nameEn}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="startDate" className="mb-1.5 block text-xs font-semibold text-petrol-900">
            {t("search.filters.dateFrom")}
          </label>
          <Input id="startDate" name="startDate" type="date" defaultValue={selected.startDate ?? ""} />
        </div>
        <div>
          <label htmlFor="endDate" className="mb-1.5 block text-xs font-semibold text-petrol-900">
            {t("search.filters.dateTo")}
          </label>
          <Input id="endDate" name="endDate" type="date" defaultValue={selected.endDate ?? ""} />
        </div>
      </div>

      <div>
        <label htmlFor="budget" className="mb-1.5 block text-xs font-semibold text-petrol-900">
          {t("search.filters.budget")}
        </label>
        <Input id="budget" name="budget" type="number" min={50} step={10} defaultValue={selected.budget ?? ""} placeholder={t("search.filters.anyBudget")} />
      </div>

      <div>
        <label htmlFor="guideType" className="mb-1.5 block text-xs font-semibold text-petrol-900">
          {t("search.filters.guideType")}
        </label>
        <Select id="guideType" name="guideType" defaultValue={selected.guideType ?? ""}>
          <option value="">{t("home.search.anyType")}</option>
          {Object.entries(GUIDE_TYPE_KEYS).map(([value, key]) => (
            <option key={value} value={value}>
              {t(key)}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <label htmlFor="minRating" className="mb-1.5 block text-xs font-semibold text-petrol-900">
          {t("search.filters.minRating")}
        </label>
        <Select id="minRating" name="minRating" defaultValue={selected.minRating ? String(selected.minRating) : ""}>
          <option value="">{t("search.filters.anyRating")}</option>
          <option value="4.5">4.5+</option>
          <option value="4">4.0+</option>
          <option value="3.5">3.5+</option>
        </Select>
      </div>

      <div className="space-y-2 border-t border-line pt-4">
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <Checkbox name="verified" value="1" defaultChecked={selected.verifiedOnly} />
          {t("search.filters.verifiedOnly")}
        </label>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <Checkbox name="available" value="1" defaultChecked={selected.availableOnly} />
          {t("search.filters.availableOnly")}
        </label>
      </div>

      <div>
        <label htmlFor="sort" className="mb-1.5 block text-xs font-semibold text-petrol-900">
          {t("label.sortBy")}
        </label>
        <Select id="sort" name="sort" defaultValue={selected.sort ?? "relevance"}>
          <option value="relevance">{t("sort.relevance")}</option>
          <option value="rating">{t("sort.rating")}</option>
          <option value="price_asc">{t("sort.priceAsc")}</option>
          <option value="price_desc">{t("sort.priceDesc")}</option>
          <option value="experience">{t("sort.experience")}</option>
        </Select>
      </div>

      <button type="submit" className="w-full rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600">
        {t("search.filters.apply")}
      </button>
    </form>
  );
}
