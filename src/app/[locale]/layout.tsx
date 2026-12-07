import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import "../globals.css";
import { isLocale, locales } from "@/lib/i18n";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  title: {
    default: "GuideHub.fi — Find professional tour guides across Europe",
    template: "%s · GuideHub.fi",
  },
  description:
    "GuideHub is the B2B marketplace connecting verified professional tour guides, tour leaders and driver-guides with travel agencies across the Baltics, Scandinavia, Central Europe and Türkiye.",
  metadataBase: new URL(env.appUrl),
};

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <html lang={locale}>
      <body className="min-h-screen bg-white text-ink antialiased">{children}</body>
    </html>
  );
}
