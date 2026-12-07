import { notFound, redirect } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth/session";

export default async function DashboardIndexPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login?next=/${locale}/dashboard`);

  if (user.role === "ADMIN") redirect(`/${locale}/dashboard/admin`);
  if (user.role === "AGENCY") redirect(`/${locale}/dashboard/agency`);
  redirect(`/${locale}/dashboard/guide`);
}
