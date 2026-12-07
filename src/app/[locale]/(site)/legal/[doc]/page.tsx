import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { getLegalDoc, type LegalDocKey } from "@/content/legal";

const DOCS: LegalDocKey[] = ["privacy", "terms", "cookies", "gdpr"];

export function generateStaticParams() {
  return DOCS.flatMap((doc) => [{ locale: "en", doc }, { locale: "tr", doc }]);
}

export default async function LegalPage({
  params,
}: {
  params: Promise<{ locale: string; doc: string }>;
}) {
  const { locale, doc } = await params;
  if (!isLocale(locale)) notFound();
  if (!DOCS.includes(doc as LegalDocKey)) notFound();
  const content = getLegalDoc(locale, doc as LegalDocKey);
  const t = getTranslator(locale);

  return (
    <div className="container-page max-w-4xl py-12">
      <nav aria-label={t("footer.legal")} className="flex flex-wrap gap-3 text-xs">
        {DOCS.map((key) => (
          <Link
            key={key}
            href={`/${locale}/legal/${key}`}
            className={`rounded-full border px-3 py-1.5 font-medium ${
              key === doc ? "border-petrol-800 bg-petrol-800 text-white" : "border-line bg-white text-slate-600 hover:bg-petrol-50"
            }`}
          >
            {t(`legal.${key}.title` as never)}
          </Link>
        ))}
      </nav>

      <h1 className="mt-6 text-3xl font-semibold text-petrol-900">{content.title}</h1>
      <p className="mt-1 text-xs text-muted">{t("legal.updated", { date: content.updated })}</p>
      <p className="mt-4 text-base leading-relaxed text-slate-700">{content.intro}</p>

      <div className="mt-6 rounded-lg border border-turquoise-200 bg-turquoise-50 px-4 py-3 text-xs text-slate-700">
        {t("legal.reviewNotice")}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("legal.toc")}</p>
          <ol className="mt-3 space-y-2 text-sm">
            {content.sections.map((section, index) => (
              <li key={section.heading}>
                <a href={`#section-${index + 1}`} className="text-slate-600 hover:text-petrol-800 hover:underline">
                  {index + 1}. {section.heading}
                </a>
              </li>
            ))}
          </ol>
        </aside>

        <article className="space-y-8">
          {content.sections.map((section, index) => (
            <section key={section.heading} id={`section-${index + 1}`} className="scroll-mt-24">
              <h2 className="text-lg font-semibold text-petrol-900">
                {index + 1}. {section.heading}
              </h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className="mt-2 text-sm leading-relaxed text-slate-700">
                  {paragraph}
                </p>
              ))}
              {section.bullets ? (
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}
