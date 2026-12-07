import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { getGuideRatings } from "@/lib/queries/guides";
import { firstParam } from "@/lib/search-params";
import { formatMoney } from "@/lib/money";
import { GUIDE_TYPE_KEYS, statusLabel } from "@/lib/status";
import { toggleFavoriteAction } from "@/lib/actions/agency";
import { PageHeader } from "@/components/layout/site-chrome";
import { Avatar, Badge, ButtonLink, EmptyState, Stars } from "@/components/ui/primitives";

export default async function AgencyFavoritesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const ctx = await requireAgency(locale);
  const sp = await searchParams;

  const favorites = await prisma.favorite.findMany({
    where: { agencyId: ctx.agencyId },
    include: {
      guideProfile: {
        include: {
          baseCity: true,
          languages: { include: { language: true } },
          expertise: { include: { category: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const ratings = await getGuideRatings(favorites.map((favorite) => favorite.guideProfileId));

  const selected = (firstParam(sp, "compare") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, 4);

  const compareHref = (guideId: string) => {
    const next = selected.includes(guideId)
      ? selected.filter((id) => id !== guideId)
      : [...selected, guideId].slice(0, 4);
    return `/${locale}/dashboard/agency/favorites${next.length ? `?compare=${next.join(",")}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("agency.favorites.title")} description={t("agency.favorites.subtitle")}>
        {selected.length >= 2 ? (
          <ButtonLink
            href={`/${locale}/dashboard/agency/discover?compare=${selected.join(",")}`}
            variant="outline"
          >
            {t("agency.discover.compare")} ({selected.length})
          </ButtonLink>
        ) : null}
      </PageHeader>

      {selected.length > 0 ? (
        <p className="rounded-lg border border-line bg-white px-4 py-2.5 text-xs text-muted">
          {t("agency.discover.selected", { count: selected.length })} · {t("agency.favorites.compareHint")}
        </p>
      ) : null}

      {favorites.length === 0 ? (
        <EmptyState
          title={t("agency.favorites.empty")}
          action={
            <ButtonLink href={`/${locale}/dashboard/agency/discover`}>{t("agency.discover.title")}</ButtonLink>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {favorites.map(({ guideProfile: guide }) => {
            const rating = ratings.get(guide.id) ?? { average: null, count: 0 };
            const typeKey = guide.guideType ? GUIDE_TYPE_KEYS[guide.guideType] : undefined;
            return (
              <li
                key={guide.id}
                className="flex h-full flex-col rounded-xl border border-line bg-white p-4"
              >
                <div className="flex items-start gap-3">
                  <Avatar src={guide.photoFileId ? `/api/files/${guide.photoFileId}` : null} name={guide.displayName} />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/${locale}/guides/${guide.id}`}
                      className="block truncate text-sm font-semibold text-petrol-900 hover:underline"
                    >
                      {guide.displayName}
                    </Link>
                    <p className="line-clamp-2 text-xs text-muted">{guide.headline ?? "—"}</p>
                    <p className="mt-1 text-xs text-muted">
                      {guide.baseCity?.nameEn ?? "—"}
                      {typeKey ? ` · ${t(typeKey)}` : ""}
                    </p>
                    <Stars rating={rating.average} count={rating.count} />
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap gap-1">
                  {guide.languages.slice(0, 4).map((language) => (
                    <span
                      key={language.languageCode}
                      className="rounded border border-line bg-sand px-1.5 py-0.5 text-[0.6875rem] text-slate-700"
                    >
                      {language.language.nameNative}
                    </span>
                  ))}
                </div>

                <div className="mt-2 flex items-center gap-2">
                  {guide.verificationStatus === "APPROVED" ? (
                    <Badge tone="success">✓ {t("label.verified")}</Badge>
                  ) : (
                    <Badge tone="neutral">{statusLabel(t, guide.verificationStatus).label}</Badge>
                  )}
                </div>

                <p className="mt-2 text-sm font-semibold text-petrol-900">
                  {guide.dailyRateCents ? formatMoney(guide.dailyRateCents, locale) : t("search.noRate")}
                  {guide.dailyRateCents ? (
                    <span className="ml-1 text-[0.6875rem] font-normal text-muted">/ {t("label.day")}</span>
                  ) : null}
                </p>

                <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                  <Link
                    href={compareHref(guide.id)}
                    className="rounded-md border border-line px-2 py-1 text-[0.6875rem] font-semibold text-slate-600 hover:border-petrol-300"
                  >
                    {selected.includes(guide.id)
                      ? t("agency.discover.removeCompare")
                      : t("agency.discover.addCompare")}
                  </Link>
                  <form action={toggleFavoriteAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="guideProfileId" value={guide.id} />
                    <input type="hidden" name="returnTo" value={`/${locale}/dashboard/agency/favorites`} />
                    <button
                      type="submit"
                      className="rounded-md border border-line px-2 py-1 text-[0.6875rem] font-semibold text-red-700 hover:border-red-300 hover:bg-red-50"
                    >
                      {t("action.remove")}
                    </button>
                  </form>
                  <Link
                    href={`/${locale}/guides/${guide.id}`}
                    className="ml-auto text-[0.6875rem] font-semibold text-petrol-700 hover:underline"
                  >
                    {t("action.viewProfile")}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
