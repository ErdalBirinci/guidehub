import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { isLocale, getTranslator } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { guideNav } from "@/lib/nav";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export default async function GuideDashboardLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const user = await requireGuide(locale);
  const t = getTranslator(locale);

  const [pendingOffers, unreadMessages] = await Promise.all([
    prisma.offer.count({
      where: { guideProfileId: user.guideProfileId, status: { in: ["SENT", "VIEWED"] } },
    }),
    prisma.message.count({
      where: {
        readAt: null,
        hiddenByAdmin: false,
        senderId: { not: user.id },
        conversation: { guideProfileId: user.guideProfileId, status: { not: "BLOCKED" } },
      },
    }),
  ]);

  const nav = guideNav(locale, t, { offers: pendingOffers, messages: unreadMessages });

  return (
    <DashboardShell locale={locale} t={t} user={user} workspace={t("guide.workspace")} nav={nav}>
      {children}
    </DashboardShell>
  );
}
