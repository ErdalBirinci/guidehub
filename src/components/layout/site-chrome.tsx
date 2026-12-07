import Link from "next/link";
import type { ReactNode } from "react";
import type { Dict, Locale } from "@/lib/i18n";
import { localeNames, locales } from "@/lib/i18n";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import type { SessionUser } from "@/lib/auth/session";

type T = (key: keyof Dict) => string;

export function Wordmark({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <span
      className={`inline-flex items-baseline gap-0.5 text-[1.35rem] font-extrabold tracking-tight ${
        tone === "light" ? "text-white" : "text-petrol-800"
      }`}
    >
      Guide
      <span className={tone === "light" ? "text-turquoise-300" : "text-turquoise-600"}>Hub</span>
      <span className={`text-[0.7rem] font-semibold ${tone === "light" ? "text-petrol-200" : "text-muted"}`}>.fi</span>
    </span>
  );
}

export function PublicHeader({
  locale,
  t,
  user,
  unreadCount,
}: {
  locale: Locale;
  t: T;
  user: SessionUser | null;
  unreadCount: number;
}) {
  const links = [
    { href: `/${locale}/guides`, label: t("nav.findGuides") },
    { href: `/${locale}/how-it-works`, label: t("nav.howItWorks") },
    { href: `/${locale}/pricing`, label: t("nav.pricing") },
    { href: `/${locale}/about`, label: t("nav.about") },
    { href: `/${locale}/contact`, label: t("nav.contact") },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Link href={`/${locale}`} aria-label={t("brand.name")} className="flex items-center gap-2">
          <Wordmark />
        </Link>

        <nav aria-label={t("nav.main")} className="hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-md px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-petrol-50 hover:text-petrol-800"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <LanguageSwitcher current={locale} label={t("language.select")} />
          {user ? (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                href={`/${locale}/notifications`}
                className="relative rounded-md px-2 py-2 text-sm text-slate-600 hover:bg-petrol-50"
                aria-label={t("nav.notifications")}
              >
                <span aria-hidden="true">✉</span>
                {unreadCount > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-500 px-1 text-[0.625rem] font-semibold text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                ) : null}
              </Link>
              <Link href={`/${locale}/dashboard`} className="rounded-lg border border-line px-3 py-2 text-sm font-semibold text-petrol-800 hover:bg-petrol-50">
                {t("nav.dashboard")}
              </Link>
            </div>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                href={`/${locale}/login`}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-petrol-800 hover:bg-petrol-50"
              >
                {t("nav.login")}
              </Link>
              <Link
                href={`/${locale}/register`}
                className="rounded-lg border border-orange-500 bg-orange-500 px-3.5 py-2 text-sm font-semibold text-white hover:bg-orange-600"
              >
                {t("nav.joinAsGuide")}
              </Link>
            </div>
          )}

          <details className="relative lg:hidden">
            <summary
              className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-lg border border-line text-petrol-800 [&::-webkit-details-marker]:hidden"
              aria-label={t("nav.menu")}
            >
              <span aria-hidden="true">☰</span>
            </summary>
            <div className="absolute right-0 top-12 w-64 rounded-xl border border-line bg-white p-3 shadow-[var(--shadow-raised)]">
              <nav aria-label={t("nav.main")} className="flex flex-col">
                {links.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    className="rounded-md px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-petrol-50"
                  >
                    {link.label}
                  </Link>
                ))}
                <div className="my-2 border-t border-line" />
                {user ? (
                  <>
                    <Link href={`/${locale}/dashboard`} className="rounded-md px-3 py-2.5 text-sm font-semibold text-petrol-800 hover:bg-petrol-50">
                      {t("nav.dashboard")}
                    </Link>
                    <Link href={`/${locale}/notifications`} className="rounded-md px-3 py-2.5 text-sm text-slate-700 hover:bg-petrol-50">
                      {t("nav.notifications")} {unreadCount > 0 ? `(${unreadCount})` : ""}
                    </Link>
                  </>
                ) : (
                  <>
                    <Link href={`/${locale}/login`} className="rounded-md px-3 py-2.5 text-sm font-semibold text-petrol-800 hover:bg-petrol-50">
                      {t("nav.login")}
                    </Link>
                    <Link href={`/${locale}/register`} className="rounded-md px-3 py-2.5 text-sm font-semibold text-orange-600 hover:bg-orange-50">
                      {t("nav.register")}
                    </Link>
                  </>
                )}
                <div className="mt-2 flex gap-1 border-t border-line px-1 pt-2">
                  {locales.map((code) => (
                    <Link
                      key={code}
                      href={`/${code}`}
                      className={`rounded px-2 py-1 text-xs ${code === locale ? "bg-petrol-800 text-white" : "text-muted hover:bg-sand"}`}
                    >
                      {localeNames[code]}
                    </Link>
                  ))}
                </div>
              </nav>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}

export function PublicFooter({ locale, t }: { locale: Locale; t: T }) {
  const columns: { title: string; links: { href: string; label: string }[] }[] = [
    {
      title: t("footer.explore"),
      links: [
        { href: `/${locale}/guides`, label: t("nav.findGuides") },
        { href: `/${locale}/how-it-works`, label: t("nav.howItWorks") },
        { href: `/${locale}/pricing`, label: t("nav.pricing") },
        { href: `/${locale}/faq`, label: t("faq.title") },
      ],
    },
    {
      title: t("footer.forAgencies"),
      links: [
        { href: `/${locale}/for-agencies`, label: t("nav.forAgencies") },
        { href: `/${locale}/register/agency`, label: t("nav.joinAsAgency") },
        { href: `/${locale}/login`, label: t("nav.login") },
      ],
    },
    {
      title: t("footer.forGuides"),
      links: [
        { href: `/${locale}/for-guides`, label: t("nav.forGuides") },
        { href: `/${locale}/register/guide`, label: t("nav.joinAsGuide") },
        { href: `/${locale}/pricing`, label: t("nav.pricing") },
      ],
    },
    {
      title: t("footer.company"),
      links: [
        { href: `/${locale}/about`, label: t("nav.about") },
        { href: `/${locale}/contact`, label: t("nav.contact") },
        { href: `/${locale}/legal/privacy`, label: t("footer.privacy") },
      ],
    },
  ];

  return (
    <footer className="mt-20 border-t border-petrol-800 bg-petrol-950 text-petrol-100">
      <div className="container-page grid gap-10 py-12 md:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-1">
          <Wordmark tone="light" />
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-petrol-200">{t("brand.tagline")}</p>
          <p className="mt-4 text-xs text-petrol-300">{t("contact.businessHours")}</p>
        </div>
        {columns.map((column) => (
          <div key={column.title}>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-turquoise-300">{column.title}</h2>
            <ul className="mt-3 space-y-2">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-petrol-100 hover:text-white hover:underline">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-petrol-800">
        <div className="container-page flex flex-col gap-3 py-5 text-xs text-petrol-300 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} GuideHub Oy. {t("footer.rights")}
          </p>
          <div className="flex flex-wrap gap-4">
            <Link href={`/${locale}/legal/privacy`} className="hover:text-white">
              {t("footer.privacy")}
            </Link>
            <Link href={`/${locale}/legal/terms`} className="hover:text-white">
              {t("footer.terms")}
            </Link>
            <Link href={`/${locale}/legal/cookies`} className="hover:text-white">
              {t("footer.cookies")}
            </Link>
            <Link href={`/${locale}/legal/gdpr`} className="hover:text-white">
              {t("footer.gdpr")}
            </Link>
          </div>
        </div>
        <div className="container-page pb-5 text-[0.6875rem] leading-relaxed text-petrol-400">
          {t("footer.demoNotice")}
        </div>
      </div>
    </footer>
  );
}

export function PageHeader({
  title,
  description,
  children,
  eyebrow,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow ? (
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-petrol-500">{eyebrow}</p>
        ) : null}
        <h1 className="mt-1 text-2xl font-semibold text-petrol-900">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}
