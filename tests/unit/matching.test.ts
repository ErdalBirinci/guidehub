import { describe, expect, it } from "vitest";
import {
  availabilityRatio,
  passesHardFilters,
  scoreGuide,
  type GuideCandidate,
  type MatchingWeights,
} from "@/lib/domain/matching";

const zeroWeights: MatchingWeights = {
  destination: 0,
  language: 0,
  availability: 0,
  expertise: 0,
  budget: 0,
  verified: 0,
  reputation: 0,
};

const candidate: GuideCandidate = {
  id: "g1",
  cityIds: ["helsinki"],
  cityNames: ["Helsinki"],
  countryCode: "FI",
  languages: [
    { code: "en", proficiency: "NATIVE" },
    { code: "fi", proficiency: "BASIC" },
  ],
  expertiseIds: ["history", "food"],
  unavailableRanges: [],
  dailyRateCents: 120_000,
  verificationStatus: "APPROVED",
  badges: ["LICENSED_GUIDE"],
  yearsExperience: 0,
  ratingAverage: null,
  reviewCount: 0,
  featured: false,
};

const utc = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe("scoreGuide", () => {
  it("returns 100 when no criteria are supplied", () => {
    expect(scoreGuide(candidate, {}, zeroWeights).score).toBe(100);
  });

  it("scores an exact city match above country coverage", () => {
    const weights = { ...zeroWeights, destination: 100 };
    expect(scoreGuide(candidate, { cityId: "helsinki" }, weights).score).toBe(100);
    expect(scoreGuide(candidate, { countryCode: "FI" }, weights).score).toBe(70);
    expect(scoreGuide(candidate, { cityId: "tallinn", countryCode: "EE" }, weights).score).toBe(0);
  });

  it("weights language proficiency, not just presence", () => {
    const weights = { ...zeroWeights, language: 100 };
    const result = scoreGuide(candidate, { languageCodes: ["en", "fi"] }, weights);
    // NATIVE (1) + BASIC (0.25) over two requested languages = 62.5%
    expect(result.score).toBe(63);
    expect(result.breakdown[0]?.detail).toContain("63%");
  });

  it("penalises rates above budget proportionally", () => {
    const weights = { ...zeroWeights, budget: 100 };
    const result = scoreGuide(candidate, { budgetMaxCents: 100_000 }, weights);
    expect(result.score).toBe(80);
    expect(result.breakdown[0]?.detail).toBe("above budget");
  });

  it("explains an availability conflict", () => {
    const unavailable = {
      ...candidate,
      unavailableRanges: [{ start: utc("2026-06-10"), end: utc("2026-06-12") }],
    };
    const weights = { ...zeroWeights, availability: 100 };
    const result = scoreGuide(
      unavailable,
      { startDate: utc("2026-06-11"), endDate: utc("2026-06-13") },
      weights,
    );
    expect(result.score).toBe(0);
    expect(availabilityRatio(unavailable, { startDate: utc("2026-06-20"), endDate: utc("2026-06-21") })).toBe(1);
  });

  it("counts expertise overlap", () => {
    const weights = { ...zeroWeights, expertise: 100 };
    expect(scoreGuide(candidate, { expertiseIds: ["history"] }, weights).score).toBe(100);
    expect(scoreGuide(candidate, { expertiseIds: ["history", "wine", "art"] }, weights).score).toBe(33);
  });
});

describe("passesHardFilters", () => {
  it("enforces verified-only", () => {
    expect(passesHardFilters(candidate, { verifiedOnly: true })).toBe(true);
    expect(passesHardFilters({ ...candidate, verificationStatus: "PENDING" }, { verifiedOnly: true })).toBe(false);
  });

  it("enforces a minimum rating", () => {
    expect(passesHardFilters({ ...candidate, ratingAverage: 3.9 }, { minRating: 4 })).toBe(false);
    expect(passesHardFilters({ ...candidate, ratingAverage: 4.2 }, { minRating: 4 })).toBe(true);
  });

  it("allows up to 20% over budget, then excludes", () => {
    expect(passesHardFilters(candidate, { budgetMaxCents: 100_000 })).toBe(true);
    expect(passesHardFilters({ ...candidate, dailyRateCents: 120_001 }, { budgetMaxCents: 100_000 })).toBe(false);
  });
});
