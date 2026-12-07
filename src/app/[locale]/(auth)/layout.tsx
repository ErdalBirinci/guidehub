import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { Wordmark } from "@/components/layout/site-chrome";
import { LanguageSwitcher } from "@/components/ui/language-switcher";

export default async function AuthLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  return (
    <div className="min-h-screen bg-sand">
      <div className="container-page flex h-16 items-center justify-between">
        <Link href={`/${locale}`} aria-label={t("brand.name")}>
          <Wordmark />
        </Link>
        <LanguageSwitcher current={locale} label={t("language.select")} />
      </div>
      <div className="container-page flex items-start justify-center pb-16 pt-6 sm:pt-10">
        <div className="w-full max-w-xl">{children}</div>
      </div>
    </div>
  );
}
