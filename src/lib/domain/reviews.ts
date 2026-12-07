import type { ReviewDirection } from "@prisma/client";

export type ReviewRatings = {
  professionalism: number;
  punctuality: number;
  communication: number;
  languageSkill: number;
  localKnowledge: number;
  overall: number;
};

export function validateRatings(ratings: ReviewRatings): string[] {
  const problems: string[] = [];
  for (const [key, value] of Object.entries(ratings)) {
    if (!Number.isInteger(value) || value < 1 || value > 5) {
      problems.push(key);
    }
  }
  return problems;
}

export function averageOf(ratings: Pick<ReviewRatings, "overall">[]): number | null {
  if (ratings.length === 0) return null;
  const sum = ratings.reduce((acc, r) => acc + r.overall, 0);
  return Math.round((sum / ratings.length) * 10) / 10;
}

export type ReviewEligibilityInput = {
  assignmentStatus: string;
  assignmentAgencyId: string;
  assignmentGuideProfileId: string;
  direction: ReviewDirection;
  actorAgencyId: string | null;
  actorGuideProfileId: string | null;
  hasExistingReview: boolean;
  completedAt?: Date | null;
};

/**
 * Only the two parties of a completed assignment may each submit exactly one
 * review, in the corresponding direction. This prevents invented reviews.
 */
export function canWriteReview(input: ReviewEligibilityInput): { allowed: boolean; reason?: string } {
  if (input.assignmentStatus !== "COMPLETED") return { allowed: false, reason: "not_completed" };
  if (input.hasExistingReview) return { allowed: false, reason: "duplicate" };
  if (input.direction === "AGENCY_TO_GUIDE") {
    if (input.actorAgencyId !== input.assignmentAgencyId) return { allowed: false, reason: "forbidden" };
  } else {
    if (input.actorGuideProfileId !== input.assignmentGuideProfileId) {
      return { allowed: false, reason: "forbidden" };
    }
  }
  return { allowed: true };
}
