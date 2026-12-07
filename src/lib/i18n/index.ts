import { defaultLocale, isLocale, resolveLocale, type Locale } from "./config";
import { en } from "./messages/en";
import { tr } from "./messages/tr";

export type Dict = typeof en;

const dictionaries: Record<Locale, Dict> = { en: en as Dict, tr: tr as Dict };

export function getDictionary(locale: string | undefined | null): Dict {
  return dictionaries[isLocale(locale ?? "") ? (locale as Locale) : defaultLocale];
}

export interface Translator {
  (key: keyof Dict, vars?: Record<string, string | number>): string;
  locale: Locale;
}

/**
 * Create a translator for a locale. Unknown keys fall back to the key itself
 * (visible during development) and placeholders are interpolated.
 */
export function getTranslator(locale: string | undefined | null): Translator {
  const resolved = resolveLocale(locale);
  const dict = dictionaries[resolved];
  const translate = ((key: keyof Dict, vars?: Record<string, string | number>) => {
    let template: string = dict[key] ?? en[key] ?? String(key);
    if (vars) {
      for (const [name, value] of Object.entries(vars)) {
        template = template.split(`{${name}}`).join(String(value));
      }
    }
    return template;
  }) as Translator;
  translate.locale = resolved;
  return translate;
}

export { locales, defaultLocale, isLocale, resolveLocale, localeNames, plannedLocales } from "./config";
export type { Locale } from "./config";
