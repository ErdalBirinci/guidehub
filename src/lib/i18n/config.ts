export const locales = ["en", "tr"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

export const localeNames: Record<Locale, string> = {
  en: "English",
  tr: "Türkçe",
};

export function isLocale(value: string | undefined | null): value is Locale {
  return value === "en" || value === "tr";
}

export function resolveLocale(value: string | undefined | null): Locale {
  return isLocale(value) ? value : defaultLocale;
}

/** Languages the platform UI is prepared for (not all are translated yet). */
export const plannedLocales = [
  { code: "fi", native: "Suomi" },
  { code: "de", native: "Deutsch" },
  { code: "sv", native: "Svenska" },
  { code: "pl", native: "Polski" },
  { code: "ru", native: "Русский" },
  { code: "no", native: "Norsk" },
  { code: "da", native: "Dansk" },
  { code: "lv", native: "Latviešu" },
  { code: "lt", native: "Lietuvių" },
  { code: "et", native: "Eesti" },
] as const;
