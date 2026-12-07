import "server-only";
import { prisma } from "@/lib/db";
import { getMatchingWeights, getSetting } from "@/lib/settings";
import {
  availabilityRatio,
  passesHardFilters,
  scoreGuide,
  type GuideCandidate,
  type MatchCriteria,
  type BreakdownItem,
} from "@/lib/domain/matching";
import { busyAssignmentRanges, busyRangesForGuide } from "@/lib/queries/availability";
import { endOfDayRange } from "@/lib/search-params";

export type GuideRating = { average: number | null; count: number };

export async function getGuideRatings(guideProfileIds: string[]): Promise<Map<string, GuideRating>> {
  if (guideProfileIds.length === 0) return new Map();
  const grouped = await prisma.review.groupBy({
    by: ["guideProfileId"],
    where: { status: "PUBLISHED", guideProfileId: { in: guideProfileIds } },
    _avg: { overall: true },
    _count: { _all: true },
  });
  const map = new Map<string, GuideRating>();
  for (const row of grouped) {
    if (!row.guideProfileId) continue;
    map.set(row.guideProfileId, {
      average: row._avg.overall ? Math.round(row._avg.overall * 10) / 10 : null,
      count: row._count._all,
    });
  }
  return map;
}

export async function getAgencyRatings(agencyIds: string[]): Promise<Map<string, GuideRating>> {
  if (agencyIds.length === 0) return new Map();
  const grouped = await prisma.review.groupBy({
    by: ["agencyId"],
    where: { status: "PUBLISHED", agencyId: { in: agencyIds } },
    _avg: { overall: true },
    _count: { _all: true },
  });
  const map = new Map<string, GuideRating>();
  for (const row of grouped) {
    if (!row.agencyId) continue;
    map.set(row.agencyId, {
      average: row._avg.overall ? Math.round(row._avg.overall * 10) / 10 : null,
      count: row._count._all,
    });
  }
  return map;
}

export type GuideSearchParams = {
  country?: string;
  city?: string;
  languages?: string[];
  startDate?: string;
  endDate?: string;
  budget?: number;
  guideType?: string;
  expertise?: string[];
  minRating?: number;
  verifiedOnly?: boolean;
  availableOnly?: boolean;
  sort?: string;
  page?: number;
  q?: string;
};

export type GuideSearchItem = {
  id: string;
  displayName: string;
  headline: string | null;
  professionalTitle: string | null;
  guideType: string | null;
  yearsExperience: number | null;
  dailyRateCents: number | null;
  baseCity: string | null;
  countryCode: string | null;
  countries: string[];
  cities: string[];
  languages: { code: string; nameNative: string; proficiency: string }[];
  expertise: { id: string; slug: string; nameEn: string; nameTr: string }[];
  verificationStatus: string;
  badges: string[];
  featured: boolean;
  rating: GuideRating;
  score: number;
  breakdown: BreakdownItem[];
  availableForDates: boolean | null;
  photoFileId: string | null;
  demoData: boolean;
};

const PAGE_SIZE = 12;

export async function searchGuides(params: GuideSearchParams, locale: string) {
  const weights = await getMatchingWeights();
  const pageSize = Number(await getSetting("search.pageSize")) || PAGE_SIZE;

  const startDate = params.startDate ? endOfDayRange(params.startDate, "start") : null;
  const endDate = params.endDate
    ? endOfDayRange(params.endDate, "end")
    : params.startDate
      ? endOfDayRange(params.startDate, "end")
      : null;

  const where = {
    isPublic: true,
    visibleInSearch: true,
    user: { status: "ACTIVE" as const, deletedAt: null },
    dailyRateCents: { not: null },
    ...(params.guideType ? { guideType: params.guideType as never } : {}),
    ...(params.verifiedOnly ? { verificationStatus: "APPROVED" as const } : {}),
    ...(params.budget ? { dailyRateCents: { lte: Math.round(params.budget * 1.2) } } : {}),
    ...(params.city || params.country
      ? {
          destinations: {
            some: params.city
              ? { cityId: params.city }
              : { city: { countryCode: params.country } },
          },
        }
      : {}),
    ...(params.languages && params.languages.length > 0
      ? { languages: { some: { languageCode: { in: params.languages } } } }
      : {}),
    ...(params.expertise && params.expertise.length > 0
      ? { expertise: { some: { categoryId: { in: params.expertise } } } }
      : {}),
    ...(params.q
      ? {
          OR: [
            { displayName: { contains: params.q, mode: "insensitive" as const } },
            { headline: { contains: params.q, mode: "insensitive" as const } },
            { bio: { contains: params.q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const records = await prisma.guideProfile.findMany({
    where,
    include: {
      baseCity: { include: { country: true } },
      destinations: { include: { city: { include: { country: true } } } },
      languages: { include: { language: true } },
      expertise: { include: { category: true } },
      availability: true,
      assignments: busyAssignmentRanges,
    },
    take: 300,
  });

  const ratings = await getGuideRatings(records.map((r) => r.id));

  const criteria: MatchCriteria = {
    cityId: params.city ?? null,
    countryCode: params.country ?? null,
    languageCodes: params.languages ?? [],
    startDate,
    endDate,
    expertiseIds: params.expertise ?? [],
    budgetMaxCents: params.budget ? Math.round(params.budget * 100) : null,
    guideType: params.guideType ?? null,
    minRating: params.minRating ?? null,
    verifiedOnly: params.verifiedOnly ?? false,
  };

  const items: GuideSearchItem[] = [];
  for (const record of records) {
    const rating = ratings.get(record.id) ?? { average: null, count: 0 };
    const candidate: GuideCandidate = {
      id: record.id,
      cityIds: record.destinations.map((d) => d.cityId),
      cityNames: record.destinations.map((d) => d.city.nameEn),
      countryCode: record.baseCity?.countryCode ?? null,
      languages: record.languages.map((l) => ({ code: l.languageCode, proficiency: l.proficiency })),
      expertiseIds: record.expertise.map((e) => e.categoryId),
      unavailableRanges: busyRangesForGuide(record),
      dailyRateCents: record.dailyRateCents,
      verificationStatus: record.verificationStatus,
      badges: record.badges,
      yearsExperience: record.yearsExperience,
      ratingAverage: rating.average,
      reviewCount: rating.count,
      featured: Boolean(record.featuredUntil && record.featuredUntil > new Date()),
    };

    if (params.minRating && (rating.average ?? 0) < params.minRating) continue;
    if (!passesHardFilters(candidate, criteria)) continue;

    const availableForDates =
      startDate && endDate ? availabilityRatio(candidate, criteria) === 1 : null;
    if (params.availableOnly && availableForDates === false) continue;

    const result = scoreGuide(candidate, criteria, weights);
    items.push({
      id: record.id,
      displayName: record.displayName,
      headline: record.headline,
      professionalTitle: record.professionalTitle,
      guideType: record.guideType,
      yearsExperience: record.yearsExperience,
      dailyRateCents: record.dailyRateCents,
      baseCity: record.baseCity?.nameEn ?? null,
      countryCode: record.baseCity?.countryCode ?? null,
      countries: [...new Set(record.destinations.map((d) => d.city.countryCode))],
      cities: record.destinations.map((d) => (locale === "tr" ? d.city.nameTr : d.city.nameEn)),
      languages: record.languages.map((l) => ({
        code: l.languageCode,
        nameNative: l.language.nameNative,
        proficiency: l.proficiency,
      })),
      expertise: record.expertise.map((e) => ({
        id: e.category.id,
        slug: e.category.slug,
        nameEn: e.category.nameEn,
        nameTr: e.category.nameTr,
      })),
      verificationStatus: record.verificationStatus,
      badges: record.badges,
      featured: candidate.featured,
      rating,
      score: result.score,
      breakdown: result.breakdown,
      availableForDates,
      photoFileId: record.photoFileId,
      demoData: record.demoData,
    });
  }

  items.sort((a, b) => {
    switch (params.sort) {
      case "price_asc":
        return (a.dailyRateCents ?? Number.MAX_SAFE_INTEGER) - (b.dailyRateCents ?? Number.MAX_SAFE_INTEGER);
      case "price_desc":
        return (b.dailyRateCents ?? 0) - (a.dailyRateCents ?? 0);
      case "rating":
        return (b.rating.average ?? 0) - (a.rating.average ?? 0) || b.rating.count - a.rating.count;
      case "experience":
        return (b.yearsExperience ?? 0) - (a.yearsExperience ?? 0);
      case "newest":
        return b.id.localeCompare(a.id);
      default:
        return b.score - a.score;
    }
  });

  const total = items.length;
  const page = Math.max(1, params.page ?? 1);
  const start = (page - 1) * pageSize;

  return {
    items: items.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    weights,
  };
}

export async function getPublicGuide(id: string, locale: string) {
  const guide = await prisma.guideProfile.findFirst({
    where: { id, isPublic: true, user: { status: "ACTIVE", deletedAt: null } },
    include: {
      user: { select: { createdAt: true, emailVerifiedAt: true } },
      baseCity: { include: { country: true } },
      destinations: { include: { city: { include: { country: true } } } },
      languages: { include: { language: true } },
      expertise: { include: { category: true } },
      availability: { where: { endDate: { gte: new Date() } }, orderBy: { startDate: "asc" }, take: 12 },
      documents: { select: { type: true, status: true, expiresAt: true } },
      reviews: {
        where: { status: "PUBLISHED", direction: "AGENCY_TO_GUIDE" },
        include: { agency: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 20,
      },
    },
  });
  if (!guide) return null;

  const rating = await getGuideRatings([guide.id]);
  const completed = await prisma.assignment.count({
    where: { guideProfileId: guide.id, status: "COMPLETED" },
  });

  const languageName = (language: { nameNative: string; nameEn: string }) =>
    locale === "tr" ? language.nameNative : language.nameNative;

  return { guide, rating: rating.get(guide.id) ?? { average: null, count: 0 }, completed, languageName };
}

export async function getFeaturedGuides(limit = 3, locale = "en") {
  const records = await prisma.guideProfile.findMany({
    where: {
      isPublic: true,
      visibleInSearch: true,
      dailyRateCents: { not: null },
      user: { status: "ACTIVE", deletedAt: null },
    },
    include: {
      baseCity: { include: { country: true } },
      languages: { include: { language: true } },
      expertise: { include: { category: true } },
    },
    orderBy: [{ featuredUntil: "desc" }, { yearsExperience: "desc" }],
    take: limit,
  });
  const ratings = await getGuideRatings(records.map((r) => r.id));
  return records.map((record) => ({
    record,
    rating: ratings.get(record.id) ?? { average: null, count: 0 },
  }));
}

export async function getPlatformCounts() {
  const [guides, cities, languages, agencies, completed] = await Promise.all([
    prisma.guideProfile.count({ where: { isPublic: true, user: { status: "ACTIVE" } } }),
    prisma.city.count({ where: { isActive: true } }),
    prisma.language.count({ where: { isActive: true } }),
    prisma.agency.count({ where: { deletedAt: null } }),
    prisma.assignment.count({ where: { status: "COMPLETED" } }),
  ]);
  return { guides, cities, languages, agencies, completed };
}
