import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { SectionHeading } from "@/components/ui/primitives";

export const metadata = { title: "FAQ" };

export default async function FaqPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const groups = [
    {
      title: t("faq.title"),
      items: [1, 2, 3, 4, 5, 6].map((index) => ({
        q: t(`home.faq.${index}.q` as never),
        a: t(`home.faq.${index}.a` as never),
      })),
    },
    {
      title: t("pricing.faq.title"),
      items: [1, 2, 3, 4].map((index) => ({
        q: t(`pricing.faq.${index}.q` as never),
        a: t(`pricing.faq.${index}.a` as never),
      })),
    },
  ];

  return (
    <div className="container-page py-12">
      <SectionHeading eyebrow={t("nav.contact")} title={t("faq.title")} description={t("faq.subtitle")} />

      <div className="mt-8 max-w-3xl space-y-8">
        {groups.map((group) => (
          <section key={group.title}>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{group.title}</h2>
            <div className="mt-3 divide-y divide-line rounded-xl border border-line bg-white">
              {group.items.map((item) => (
                <details key={item.q} className="group px-5 py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-petrol-900 [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <span className="text-muted transition-transform group-open:rotate-45" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{item.a}</p>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>

      <p className="mt-8 text-sm text-muted">
        {t("contact.responseTime")}{" "}
        <Link href={`/${locale}/contact`} className="font-semibold text-petrol-700 underline">
          {t("contact.title")}
        </Link>
      </p>
    </div>
  );
}
