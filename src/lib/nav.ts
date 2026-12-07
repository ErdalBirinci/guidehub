import type { Dict, Locale } from "@/lib/i18n";
import type { NavItem } from "@/components/layout/dashboard-nav";

type T = (key: keyof Dict) => string;

export function guideNav(locale: Locale, t: T, counts?: { opportunities?: number; offers?: number; messages?: number }): NavItem[] {
  const base = `/${locale}/dashboard/guide`;
  return [
    { href: base, label: t("guide.nav.overview") },
    { href: `${base}/profile`, label: t("guide.nav.profile") },
    { href: `${base}/verification`, label: t("guide.nav.verification") },
    { href: `${base}/availability`, label: t("guide.nav.availability") },
    { href: `${base}/opportunities`, label: t("guide.nav.opportunities"), badge: counts?.opportunities },
    { href: `${base}/applications`, label: t("guide.nav.applications") },
    { href: `${base}/offers`, label: t("guide.nav.offers"), badge: counts?.offers },
    { href: `${base}/assignments`, label: t("guide.nav.assignments") },
    { href: `${base}/messages`, label: t("guide.nav.messages"), badge: counts?.messages },
    { href: `${base}/reviews`, label: t("guide.nav.reviews") },
    { href: `${base}/analytics`, label: t("guide.nav.analytics") },
    { href: `${base}/subscription`, label: t("guide.nav.subscription") },
    { href: `${base}/settings`, label: t("guide.nav.settings") },
  ];
}

export function agencyNav(locale: Locale, t: T, counts?: { applications?: number; offers?: number; messages?: number }): NavItem[] {
  const base = `/${locale}/dashboard/agency`;
  return [
    { href: base, label: t("agency.nav.overview") },
    { href: `${base}/discover`, label: t("agency.nav.discover") },
    { href: `${base}/favorites`, label: t("agency.nav.favorites") },
    { href: `${base}/listings`, label: t("agency.nav.listings") },
    { href: `${base}/applications`, label: t("agency.nav.applications"), badge: counts?.applications },
    { href: `${base}/offers`, label: t("agency.nav.offers"), badge: counts?.offers },
    { href: `${base}/assignments`, label: t("agency.nav.assignments") },
    { href: `${base}/messages`, label: t("agency.nav.messages"), badge: counts?.messages },
    { href: `${base}/reviews`, label: t("agency.nav.reviews") },
    { href: `${base}/analytics`, label: t("agency.nav.analytics") },
    { href: `${base}/team`, label: t("agency.nav.team") },
    { href: `${base}/company`, label: t("agency.nav.company") },
    { href: `${base}/subscription`, label: t("agency.nav.subscription") },
    { href: `${base}/settings`, label: t("agency.nav.settings") },
  ];
}

export function adminNav(locale: Locale, t: T, counts?: { verification?: number; reports?: number }): NavItem[] {
  const base = `/${locale}/dashboard/admin`;
  return [
    { href: base, label: t("admin.nav.overview") },
    { href: `${base}/users`, label: t("admin.nav.users") },
    { href: `${base}/verification`, label: t("admin.nav.guideVerification"), badge: counts?.verification },
    { href: `${base}/agencies`, label: t("admin.nav.agencyVerification") },
    { href: `${base}/listings`, label: t("admin.nav.listings") },
    { href: `${base}/applications`, label: t("admin.nav.applications") },
    { href: `${base}/assignments`, label: t("admin.nav.assignments") },
    { href: `${base}/reviews`, label: t("admin.nav.reviews") },
    { href: `${base}/reports`, label: t("admin.nav.reports"), badge: counts?.reports },
    { href: `${base}/messages`, label: t("admin.nav.messages") },
    { href: `${base}/subscriptions`, label: t("admin.nav.subscriptions") },
    { href: `${base}/commissions`, label: t("admin.nav.commissions") },
    { href: `${base}/payments`, label: t("admin.nav.payments") },
    { href: `${base}/destinations`, label: t("admin.nav.destinations") },
    { href: `${base}/languages`, label: t("admin.nav.languages") },
    { href: `${base}/expertise`, label: t("admin.nav.expertise") },
    { href: `${base}/promotions`, label: t("admin.nav.promotions") },
    { href: `${base}/settings`, label: t("admin.nav.settings") },
    { href: `${base}/support`, label: t("admin.nav.support") },
    { href: `${base}/audit`, label: t("admin.nav.audit") },
    { href: `${base}/analytics`, label: t("admin.nav.analytics") },
  ];
}
