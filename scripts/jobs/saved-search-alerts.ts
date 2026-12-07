/**
 * Saved-search alerts.
 *
 * Runs outside Next (tsx), so it talks to Prisma directly. It deliberately does
 * not import `@/lib/notifications`: that module imports `server-only`, which
 * only resolves inside a Next server bundle. The rows written here use the same
 * Notification shape and title/body keys as the in-app notification centre.
 *
 * Deduplication: one notification per user + link since the previous run.
 * Cursor: PlatformSetting `jobs.savedSearchAlerts.lastRun` ({ at: ISO }).
 *
 * Usage: npm run jobs:saved-search-alerts
 */
import type { Prisma } from "@prisma/client";
import { loadLocalEnv } from "./env";

const DAY_MS = 86_400_000;
const LAST_RUN_KEY = "jobs.savedSearchAlerts.lastRun";
const MAX_MATCHES_PER_SEARCH = 50;

type SavedQuery = {
  country?: string | null;
  city?: string | null;
  languages?: string[];
  expertise?: string[];
  budget?: number | null;
  guideType?: string | null;
  verifiedOnly?: boolean;
};

type PendingNotification = Prisma.NotificationCreateManyInput;

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.length > 0) : [];
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function optionalNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function readSince(value: unknown): Date {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const at = (value as Record<string, unknown>).at;
    if (typeof at === "string") {
      const parsed = new Date(at);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
  }
  return new Date(Date.now() - DAY_MS);
}

function parseQuery(value: Prisma.JsonValue | null): SavedQuery {
  const record = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    country: optionalString(record.country),
    city: optionalString(record.city),
    languages: stringArray(record.languages),
    expertise: stringArray(record.expertise),
    budget: optionalNumber(record.budget),
    guideType: optionalString(record.guideType),
    verifiedOnly: record.verifiedOnly === true,
  };
}

function guideWhere(query: SavedQuery, since: Date): Prisma.GuideProfileWhereInput {
  const languages = query.languages ?? [];
  const expertise = query.expertise ?? [];
  return {
    isPublic: true,
    visibleInSearch: true,
    ...(query.verifiedOnly ? { verificationStatus: "APPROVED" as const } : {}),
    user: { status: "ACTIVE", deletedAt: null },
    OR: [{ createdAt: { gt: since } }, { verifiedAt: { gt: since } }],
    ...(query.guideType ? { guideType: query.guideType as never } : {}),
    ...(query.budget ? { dailyRateCents: { lte: Math.round(query.budget * 1.2) } } : {}),
    ...(query.city || query.country
      ? {
          destinations: {
            some: query.city ? { cityId: query.city } : { city: { countryCode: query.country as string } },
          },
        }
      : {}),
    ...(languages.length > 0 ? { languages: { some: { languageCode: { in: languages } } } } : {}),
    ...(expertise.length > 0 ? { expertise: { some: { categoryId: { in: expertise } } } } : {}),
  };
}

function listingWhere(query: SavedQuery, since: Date): Prisma.JobListingWhereInput {
  const languages = query.languages ?? [];
  const expertise = query.expertise ?? [];
  return {
    status: "PUBLISHED",
    deletedAt: null,
    publishedAt: { gt: since },
    ...(query.guideType ? { guideType: query.guideType as never } : {}),
    ...(query.budget ? { dailyBudgetCents: { lte: Math.round(query.budget * 100) } } : {}),
    ...(query.city ? { cityId: query.city } : {}),
    ...(query.country ? { countryCode: query.country } : {}),
    ...(languages.length > 0 ? { languages: { some: { languageCode: { in: languages } } } } : {}),
    ...(expertise.length > 0 ? { expertise: { some: { categoryId: { in: expertise } } } } : {}),
  };
}

async function main(): Promise<void> {
  loadLocalEnv();

  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();

  try {
    const setting = await prisma.platformSetting.findUnique({ where: { key: LAST_RUN_KEY } });
    const since = readSince(setting?.value ?? null);
    const nextRun = new Date();

    const searches = await prisma.savedSearch.findMany({
      include: { user: { select: { id: true, locale: true } } },
      orderBy: { createdAt: "asc" },
    });

    const existing = await prisma.notification.findMany({
      where: { createdAt: { gte: since }, link: { not: null } },
      select: { userId: true, link: true },
    });
    const seen = new Map<string, Set<string>>();
    for (const row of existing) {
      if (!row.link) continue;
      const links = seen.get(row.userId) ?? new Set<string>();
      links.add(row.link);
      seen.set(row.userId, links);
    }

    const pending: PendingNotification[] = [];
    let scanned = 0;

    for (const search of searches) {
      scanned += 1;
      const query = parseQuery(search.query);
      const locale = search.user.locale;
      const links = seen.get(search.userId) ?? new Set<string>();

      if (search.audience === "AGENCY") {
        const guides = await prisma.guideProfile.findMany({
          where: guideWhere(query, since),
          select: { id: true, displayName: true },
          orderBy: { createdAt: "desc" },
          take: MAX_MATCHES_PER_SEARCH,
        });
        for (const guide of guides) {
          const link = `/${locale}/guides/${guide.id}`;
          if (links.has(link)) continue;
          links.add(link);
          pending.push({
            userId: search.userId,
            type: "SYSTEM",
            titleKey: "notify.system.title",
            bodyKey: "notify.system.body",
            params: { search: search.name, guide: guide.displayName },
            link,
          });
        }
      } else {
        const listings = await prisma.jobListing.findMany({
          where: listingWhere(query, since),
          select: { id: true, title: true },
          orderBy: { publishedAt: "desc" },
          take: MAX_MATCHES_PER_SEARCH,
        });
        for (const listing of listings) {
          const link = `/${locale}/dashboard/guide/opportunities/${listing.id}`;
          if (links.has(link)) continue;
          links.add(link);
          pending.push({
            userId: search.userId,
            type: "SYSTEM",
            titleKey: "notify.system.title",
            bodyKey: "notify.system.body",
            params: { search: search.name, listing: listing.title },
            link,
          });
        }
      }

      seen.set(search.userId, links);
    }

    await prisma.$transaction([
      ...(pending.length > 0 ? [prisma.notification.createMany({ data: pending })] : []),
      prisma.platformSetting.upsert({
        where: { key: LAST_RUN_KEY },
        create: {
          key: LAST_RUN_KEY,
          value: { at: nextRun.toISOString() },
          description: "Saved-search alert cursor (managed by jobs:saved-search-alerts).",
        },
        update: { value: { at: nextRun.toISOString() } },
      }),
    ]);

    console.log(
      `[saved-search-alerts] searched=${scanned} notifications=${pending.length} since=${since.toISOString()}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("[saved-search-alerts] failed", error);
  process.exitCode = 1;
});
