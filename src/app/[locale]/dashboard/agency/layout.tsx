import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { agencyNav } from "@/lib/nav";
import { prisma } from "@/lib/db";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export default async function AgencyDashboardLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const ctx = await requireAgency(locale);
  const t = getTranslator(locale);

  const members = await prisma.agencyMember.findMany({
    where: { agencyId: ctx.agencyId },
    select: { userId: true },
  });
  const memberIds = members.map((member) => member.userId);

  const [applications, offers, messages] = await Promise.all([
    prisma.application.count({
      where: { listing: { agencyId: ctx.agencyId }, status: "SUBMITTED" },
    }),
    prisma.offer.count({
      where: { agencyId: ctx.agencyId, status: { in: ["SENT", "VIEWED"] } },
    }),
    prisma.message.count({
      where: {
        conversation: { agencyId: ctx.agencyId },
        readAt: null,
        hiddenByAdmin: false,
        ...(memberIds.length > 0 ? { senderId: { notIn: memberIds } } : {}),
      },
    }),
  ]);

  return (
    <DashboardShell
      locale={locale}
      t={t}
      user={ctx.user}
      workspace={`${t("agency.workspace")} · ${ctx.agencyName}`}
      nav={agencyNav(locale, t, { applications, offers, messages })}
    >
      {children}
    </DashboardShell>
  );
}
