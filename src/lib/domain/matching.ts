/**
 * Explainable guide matching.
 *
 * The score is a weighted average over the criteria that the searcher actually
 * specified. Each criterion contributes 0..1 and the result is always explained
 * in the UI. Nothing here hides guides silently: callers receive the breakdown
 * so low scores can still be displayed and sorted differently.
 */

export type MatchingWeights = {
  destination: number;
  language: number;
  availability: number;
  expertise: number;
  budget: number;
  verified: number;
  reputation: number;
};

export type ProficiencyLevel =
  | "NATIVE"
  | "FLUENT"
  | "PROFESSIONAL"
  | "INTERMEDIATE"
  | "BASIC";

export type GuideCandidate = {
  id: string;
  cityIds: string[];
  cityNames: string[];
  countryCode: string | null;
  languages: { code: string; proficiency: ProficiencyLevel }[];
  expertiseIds: string[];
  /** Date ranges the guide is explicitly unavailable for. */
  unavailableRanges: { start: Date; end: Date }[];
  dailyRateCents: number | null;
  verificationStatus: "NOT_SUBMITTED" | "PENDING" | "APPROVED" | "REJECTED" | "ADDITIONAL_INFO_REQUIRED" | "EXPIRED";
  badges: string[];
  yearsExperience: number | null;
  ratingAverage: number | null;
  reviewCount: number;
  featured: boolean;
};

export type MatchCriteria = {
  cityId?: string | null;
  countryCode?: string | null;
  languageCodes?: string[];
  startDate?: Date | null;
  endDate?: Date | null;
  expertiseIds?: string[];
  budgetMaxCents?: number | null;
  guideType?: string | null;
  minRating?: number | null;
  verifiedOnly?: boolean;
};

export type BreakdownItem = {
  criterion: keyof MatchingWeights;
  weight: number;
  ratio: number;
  detail: string;
};

export type MatchResult = {
  score: number;
  breakdown: BreakdownItem[];
  excluded?: string;
};

const PROFICIENCY_SCORE: Record<ProficiencyLevel, number> = {
  NATIVE: 1,
  FLUENT: 1,
  PROFESSIONAL: 1,
  INTERMEDIATE: 0.6,
  BASIC: 0.25,
};

function overlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
  return aStart.getTime() <= bEnd.getTime() && bStart.getTime() <= aEnd.getTime();
}

export function availabilityRatio(candidate: GuideCandidate, criteria: MatchCriteria): number {
  if (!criteria.startDate || !criteria.endDate) return 1;
  const conflict = candidate.unavailableRanges.some((range) =>
    overlap(range.start, range.end, criteria.startDate as Date, criteria.endDate as Date),
  );
  return conflict ? 0 : 1;
}

export function scoreGuide(
  candidate: GuideCandidate,
  criteria: MatchCriteria,
  weights: MatchingWeights,
): MatchResult {
  const breakdown: BreakdownItem[] = [];

  // Destination — explicit city beats country-wide coverage.
  if (criteria.cityId || criteria.countryCode) {
    let ratio = 0;
    let detail = "outside search area";
    if (criteria.cityId && candidate.cityIds.includes(criteria.cityId)) {
      ratio = 1;
      detail = "works in this city";
    } else if (criteria.countryCode && candidate.countryCode === criteria.countryCode) {
      ratio = 0.7;
      detail = "works in this country";
    }
    breakdown.push({ criterion: "destination", weight: weights.destination, ratio, detail });
  }

  // Language — proportion of requested languages covered, weighted by proficiency.
  if (criteria.languageCodes && criteria.languageCodes.length > 0) {
    const requested = criteria.languageCodes;
    let total = 0;
    let matched = 0;
    for (const code of requested) {
      total += 1;
      const spoken = candidate.languages.find((l) => l.code === code);
      if (spoken) matched += PROFICIENCY_SCORE[spoken.proficiency] ?? 0.5;
    }
    const ratio = total > 0 ? matched / total : 0;
    breakdown.push({
      criterion: "language",
      weight: weights.language,
      ratio,
      detail: `${Math.round(ratio * 100)}% of requested languages`,
    });
  }

  // Availability
  if (criteria.startDate && criteria.endDate) {
    const ratio = availabilityRatio(candidate, criteria);
    breakdown.push({
      criterion: "availability",
      weight: weights.availability,
      ratio,
      detail: ratio === 1 ? "available for the dates" : "unavailable for the dates",
    });
  }

  // Expertise
  if (criteria.expertiseIds && criteria.expertiseIds.length > 0) {
    const matched = criteria.expertiseIds.filter((id) => candidate.expertiseIds.includes(id)).length;
    const ratio = matched / criteria.expertiseIds.length;
    breakdown.push({
      criterion: "expertise",
      weight: weights.expertise,
      ratio,
      detail: `${matched} of ${criteria.expertiseIds.length} expertise areas`,
    });
  }

  // Budget — a guide above budget still appears, with a lower score.
  if (criteria.budgetMaxCents && criteria.budgetMaxCents > 0 && candidate.dailyRateCents !== null) {
    const budget = criteria.budgetMaxCents;
    const rate = candidate.dailyRateCents;
    let ratio: number;
    if (rate <= budget) ratio = 1;
    else ratio = Math.max(0, 1 - (rate - budget) / budget);
    breakdown.push({
      criterion: "budget",
      weight: weights.budget,
      ratio,
      detail: rate <= budget ? "within budget" : "above budget",
    });
  }

  if (criteria.verifiedOnly || criteria.minRating) {
    breakdown.push({
      criterion: "verified",
      weight: weights.verified,
      ratio: candidate.verificationStatus === "APPROVED" ? 1 : 0,
      detail: candidate.verificationStatus === "APPROVED" ? "verified credentials" : "not verified",
    });
  }

  // Reputation blends rating with depth of experience.
  if (candidate.reviewCount > 0 || (candidate.yearsExperience ?? 0) > 0) {
    const ratingPart = candidate.ratingAverage ? candidate.ratingAverage / 5 : 0.5;
    const experiencePart = Math.min((candidate.yearsExperience ?? 0) / 15, 1);
    const ratio = candidate.reviewCount > 0 ? ratingPart * 0.7 + experiencePart * 0.3 : experiencePart;
    breakdown.push({
      criterion: "reputation",
      weight: weights.reputation,
      ratio,
      detail:
        candidate.reviewCount > 0
          ? `${candidate.ratingAverage?.toFixed(1)} from ${candidate.reviewCount} reviews`
          : "experience only, no reviews yet",
    });
  }

  const totalWeight = breakdown.reduce((sum, item) => sum + item.weight, 0);
  const weighted = breakdown.reduce((sum, item) => sum + item.weight * item.ratio, 0);
  const score = totalWeight === 0 ? 100 : Math.round((weighted / totalWeight) * 100);

  return { score, breakdown };
}

/** Filters applied before scoring. Explicit user filters may exclude records. */
export function passesHardFilters(candidate: GuideCandidate, criteria: MatchCriteria): boolean {
  if (criteria.verifiedOnly && candidate.verificationStatus !== "APPROVED") return false;
  if (criteria.minRating && (candidate.ratingAverage ?? 0) < criteria.minRating) return false;
  if (criteria.budgetMaxCents && candidate.dailyRateCents !== null) {
    // Allow up to 20% over budget so the user still sees close options.
    if (candidate.dailyRateCents > criteria.budgetMaxCents * 1.2) return false;
  }
  return true;
}
