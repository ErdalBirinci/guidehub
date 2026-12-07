import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { PublicFooter, PublicHeader } from "@/components/layout/site-chrome";

export default async function SiteLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const user = await getCurrentUser();
  const unreadCount = user
    ? await prisma.notification.count({ where: { userId: user.id, readAt: null } })
    : 0;

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
      >
        {t("action.skipToContent")}
      </a>
      <PublicHeader locale={locale} t={t} user={user} unreadCount={unreadCount} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <PublicFooter locale={locale} t={t} />
    </div>
  );
}
