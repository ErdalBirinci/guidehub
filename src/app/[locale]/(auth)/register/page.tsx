import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { Card } from "@/components/ui/primitives";

export const metadata = { title: "Create an account" };

export default async function RegisterChooserPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const options = [
    {
      href: `/${locale}/register/guide`,
      title: t("auth.register.asGuide"),
      body: t("auth.register.asGuideHelp"),
      badge: t("label.guide"),
    },
    {
      href: `/${locale}/register/agency`,
      title: t("auth.register.asAgency"),
      body: t("auth.register.asAgencyHelp"),
      badge: t("label.agency"),
    },
  ];

  return (
    <div>
      <h1 className="text-2xl font-semibold text-petrol-900">{t("auth.register.title")}</h1>
      <p className="mt-1.5 text-sm text-muted">{t("auth.register.subtitle")}</p>

      <div className="mt-6 grid gap-4">
        {options.map((option) => (
          <Link key={option.href} href={option.href} className="group">
            <Card className="flex items-start gap-4 p-5 transition-colors group-hover:border-petrol-300">
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-petrol-50 text-sm font-semibold text-petrol-800">
                {option.badge === t("label.guide") ? "G" : "A"}
              </span>
              <span>
                <span className="block text-base font-semibold text-petrol-900">{option.title}</span>
                <span className="mt-1 block text-sm text-muted">{option.body}</span>
              </span>
              <span className="ml-auto self-center text-petrol-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true">
                →
              </span>
            </Card>
          </Link>
        ))}
      </div>

      <p className="mt-6 text-sm text-muted">
        {t("auth.register.haveAccount")}{" "}
        <Link href={`/${locale}/login`} className="font-semibold text-petrol-800 hover:underline">
          {t("nav.login")}
        </Link>
      </p>
      <p className="mt-4 rounded-lg border border-line bg-white p-3 text-xs leading-relaxed text-muted">
        {t("auth.register.demoNotice")}
      </p>
    </div>
  );
}
