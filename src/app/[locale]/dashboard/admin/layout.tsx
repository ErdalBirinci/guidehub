import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAdmin } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { adminNav } from "@/lib/nav";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export default async function AdminLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const user = await requireAdmin(locale);

  const [verification, reports] = await Promise.all([
    prisma.guideDocument.count({ where: { status: { in: ["PENDING", "ADDITIONAL_INFO_REQUIRED"] } } }),
    prisma.report.count({ where: { status: { in: ["OPEN", "REVIEWING"] } } }),
  ]);

  return (
    <DashboardShell
      locale={locale}
      t={t}
      user={user}
      workspace={t("admin.workspace")}
      nav={adminNav(locale, t, { verification, reports })}
    >
      {children}
    </DashboardShell>
  );
}
