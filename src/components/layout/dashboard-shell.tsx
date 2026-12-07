import Link from "next/link";
import type { ReactNode } from "react";
import type { Dict, Locale } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { logoutAction } from "@/lib/actions/auth";
import type { SessionUser } from "@/lib/auth/session";
import { Wordmark } from "./site-chrome";
import { DashboardNav, type NavItem } from "./dashboard-nav";

type T = (key: keyof Dict) => string;

export async function DashboardShell({
  locale,
  t,
  user,
  workspace,
  nav,
  children,
}: {
  locale: Locale;
  t: T;
  user: SessionUser;
  workspace: string;
  nav: NavItem[];
  children: ReactNode;
}) {
  const unread = await prisma.notification.count({ where: { userId: user.id, readAt: null } });

  return (
    <div className="min-h-screen bg-sand/70">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow"
      >
        {t("action.skipToContent")}
      </a>

      <header className="border-b border-line bg-white">
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href={`/${locale}`} aria-label={t("brand.name")}>
              <Wordmark />
            </Link>
            <span className="hidden h-5 w-px bg-line sm:block" aria-hidden="true" />
            <span className="hidden text-sm font-medium text-muted sm:block">{workspace}</span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/${locale}/notifications`}
              className="relative rounded-lg border border-line px-3 py-2 text-sm text-slate-700 hover:bg-sand"
            >
              <span aria-hidden="true">✉</span>
              <span className="ml-1.5 hidden sm:inline">{t("nav.notifications")}</span>
              {unread > 0 ? (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-500 px-1 text-[0.625rem] font-semibold text-white">
                  {unread > 9 ? "9+" : unread}
                </span>
              ) : null}
            </Link>
            <details className="relative">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium text-petrol-900 hover:bg-sand [&::-webkit-details-marker]:hidden">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-petrol-100 text-xs font-semibold text-petrol-800">
                  {user.firstName.charAt(0)}
                  {user.lastName.charAt(0)}
                </span>
                <span className="hidden sm:inline">{user.firstName}</span>
              </summary>
              <div className="absolute right-0 z-50 mt-2 w-56 rounded-xl border border-line bg-white p-2 shadow-[var(--shadow-raised)]">
                <p className="px-3 py-2 text-xs text-muted">{user.email}</p>
                <Link
                  href={`/${locale}/notifications`}
                  className="block rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-sand"
                >
                  {t("nav.notifications")}
                </Link>
                <Link
                  href={`/${locale}/account`}
                  className="block rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-sand"
                >
                  {t("account.settings")}
                </Link>
                <Link
                  href={`/${locale}`}
                  className="block rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-sand"
                >
                  {t("nav.findGuides")}
                </Link>
                <form action={logoutAction} className="mt-1 border-t border-line pt-1">
                  <input type="hidden" name="locale" value={locale} />
                  <button
                    type="submit"
                    className="w-full rounded-md px-3 py-2 text-left text-sm font-medium text-red-700 hover:bg-red-50"
                  >
                    {t("nav.logout")}
                  </button>
                </form>
              </div>
            </details>
          </div>
        </div>
      </header>

      {!user.emailVerifiedAt ? (
        <div className="border-b border-amber-200 bg-amber-50">
          <div className="container-page flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm text-amber-900">
            <p>
              <strong>{t("auth.verify.requiredTitle")}</strong> — {t("auth.verify.requiredBody")}
            </p>
            <Link
              href={`/${locale}/verify-email`}
              className="rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              {t("auth.verify.resend")}
            </Link>
          </div>
        </div>
      ) : null}

      <div className="container-page py-6">
        <div className="lg:grid lg:grid-cols-[236px_minmax(0,1fr)] lg:gap-8">
          <aside className="hidden lg:block">
            <div className="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto pb-6">
              <DashboardNav items={nav} />
            </div>
          </aside>
          <div className="min-w-0">
            <div className="mb-4 lg:hidden">
              <DashboardNav items={nav} mobile />
            </div>
            <main id="main">{children}</main>
          </div>
        </div>
      </div>
    </div>
  );
}
