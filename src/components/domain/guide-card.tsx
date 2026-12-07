import Link from "next/link";
import { Avatar, Badge, Stars } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/money";
import type { Dict, Locale } from "@/lib/i18n";
import { GUIDE_TYPE_KEYS } from "@/lib/status";

export type GuideCardData = {
  id: string;
  name: string;
  headline: string | null;
  guideType: string | null;
  city: string | null;
  countryCode: string | null;
  languages: string[];
  rating: { average: number | null; count: number };
  dailyRateCents: number | null;
  verificationStatus: string;
  badges: string[];
  featured: boolean;
  availableForDates?: boolean | null;
  score?: number;
  photoFileId?: string | null;
  demoData?: boolean;
};

type T = (key: keyof Dict, vars?: Record<string, string | number>) => string;

export function GuideCard({
  guide,
  locale,
  t,
  showScore = false,
  showAvailability = false,
}: {
  guide: GuideCardData;
  locale: Locale;
  t: T;
  showScore?: boolean;
  showAvailability?: boolean;
}) {
  const typeKey = guide.guideType ? GUIDE_TYPE_KEYS[guide.guideType] : undefined;

  return (
    <article className="group relative flex h-full flex-col rounded-xl border border-line bg-white p-5 transition-shadow hover:shadow-[var(--shadow-card)]">
      <div className="flex items-start gap-3">
        <Avatar
          src={guide.photoFileId ? `/api/files/${guide.photoFileId}` : null}
          name={guide.name}
          size={56}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="truncate text-base font-semibold text-petrol-900">
              <Link href={`/${locale}/guides/${guide.id}`} className="hover:underline">
                {guide.name}
              </Link>
            </h3>
            {guide.verificationStatus === "APPROVED" ? (
              <Badge tone="success">✓ {t("label.verified")}</Badge>
            ) : guide.verificationStatus === "PENDING" ? (
              <Badge tone="warning">{t("status.pendingReview")}</Badge>
            ) : null}
            {guide.featured ? <Badge tone="orange">{t("search.featured")}</Badge> : null}
          </div>
          <p className="mt-0.5 line-clamp-2 text-sm text-muted">{guide.headline ?? "—"}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            <span>
              {guide.city ?? "—"}
              {guide.countryCode ? `, ${guide.countryCode}` : ""}
            </span>
            {typeKey ? <span aria-hidden="true">·</span> : null}
            {typeKey ? <span>{t(typeKey)}</span> : null}
            <span aria-hidden="true">·</span>
            <Stars rating={guide.rating.average} count={guide.rating.count} />
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1">
        {guide.languages.slice(0, 5).map((language) => (
          <span key={language} className="rounded border border-line bg-sand px-1.5 py-0.5 text-[0.6875rem] text-slate-700">
            {language}
          </span>
        ))}
        {guide.languages.length > 5 ? (
          <span className="px-1 py-0.5 text-[0.6875rem] text-muted">+{guide.languages.length - 5}</span>
        ) : null}
      </div>

      <div className="mt-auto flex items-end justify-between gap-3 pt-4">
        <div>
          {guide.dailyRateCents !== null ? (
            <p className="text-sm font-semibold text-petrol-900">
              {formatMoney(guide.dailyRateCents, locale)}
              <span className="ml-1 text-xs font-normal text-muted">/ {t("label.day")}</span>
            </p>
          ) : (
            <p className="text-sm text-muted">{t("search.noRate")}</p>
          )}
          {showAvailability && guide.availableForDates !== null && guide.availableForDates !== undefined ? (
            <p
              className={`mt-1 text-[0.6875rem] font-medium ${
                guide.availableForDates ? "text-emerald-700" : "text-amber-700"
              }`}
            >
              {guide.availableForDates ? t("search.availableOn") : t("search.unavailableOn")}
            </p>
          ) : null}
          {showScore && typeof guide.score === "number" ? (
            <p className="mt-1 text-[0.6875rem] text-muted">{t("search.score", { score: guide.score })}</p>
          ) : null}
        </div>
        <Link
          href={`/${locale}/guides/${guide.id}`}
          className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-petrol-800 hover:border-petrol-300 hover:bg-petrol-50"
        >
          {t("action.viewProfile")}
        </Link>
      </div>

      {guide.demoData ? (
        <p className="mt-3 border-t border-dashed border-line pt-2 text-[0.625rem] uppercase tracking-wide text-slate-400">
          {t("common.demo")}
        </p>
      ) : null}
    </article>
  );
}
