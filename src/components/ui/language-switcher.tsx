"use client";

import { usePathname, useRouter } from "next/navigation";
import { locales, localeNames, type Locale } from "@/lib/i18n";

export function LanguageSwitcher({ current, label }: { current: Locale; label: string }) {
  const pathname = usePathname() || "/";
  const router = useRouter();

  function change(locale: Locale) {
    const segments = pathname.split("/");
    if (segments[1] && (locales as readonly string[]).includes(segments[1])) {
      segments[1] = locale;
    } else {
      segments.splice(1, 0, locale);
    }
    document.cookie = `gh_locale=${locale}; path=/; max-age=31536000; samesite=lax`;
    router.push(segments.join("/") || `/${locale}`);
    router.refresh();
  }

  return (
    <label className="inline-flex items-center gap-1.5 text-sm text-muted">
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className="text-xs">🌐</span>
      <select
        value={current}
        onChange={(event) => change(event.target.value as Locale)}
        className="cursor-pointer rounded-md border border-transparent bg-transparent py-1 pr-6 text-sm font-medium text-petrol-800 hover:border-line focus:border-petrol-300"
        aria-label={label}
      >
        {locales.map((locale) => (
          <option key={locale} value={locale}>
            {localeNames[locale]}
          </option>
        ))}
      </select>
    </label>
  );
}
