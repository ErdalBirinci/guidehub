import { describe, expect, it } from "vitest";
import { averageOf, canWriteReview, validateRatings } from "@/lib/domain/reviews";

const base = {
  assignmentStatus: "COMPLETED",
  assignmentAgencyId: "agency-1",
  assignmentGuideProfileId: "guide-1",
  hasExistingReview: false,
};

describe("canWriteReview", () => {
  it("allows the agency of a completed assignment", () => {
    expect(
      canWriteReview({
        ...base,
        direction: "AGENCY_TO_GUIDE",
        actorAgencyId: "agency-1",
        actorGuideProfileId: null,
      }),
    ).toEqual({ allowed: true });
  });

  it("allows the guide of a completed assignment", () => {
    expect(
      canWriteReview({
        ...base,
        direction: "GUIDE_TO_AGENCY",
        actorAgencyId: null,
        actorGuideProfileId: "guide-1",
      }),
    ).toEqual({ allowed: true });
  });

  it("rejects reviews before completion", () => {
    const result = canWriteReview({
      ...base,
      assignmentStatus: "CONFIRMED",
      direction: "AGENCY_TO_GUIDE",
      actorAgencyId: "agency-1",
      actorGuideProfileId: null,
    });
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("not_completed");
  });

  it("rejects a second review in the same direction", () => {
    const result = canWriteReview({
      ...base,
      hasExistingReview: true,
      direction: "AGENCY_TO_GUIDE",
      actorAgencyId: "agency-1",
      actorGuideProfileId: null,
    });
    expect(result.reason).toBe("duplicate");
  });

  it("rejects an unrelated account", () => {
    const result = canWriteReview({
      ...base,
      direction: "AGENCY_TO_GUIDE",
      actorAgencyId: "agency-2",
      actorGuideProfileId: null,
    });
    expect(result.reason).toBe("forbidden");
  });
});

describe("validateRatings", () => {
  it("accepts 1..5 integers", () => {
    expect(
      validateRatings({
        professionalism: 5,
        punctuality: 4,
        communication: 5,
        languageSkill: 4,
        localKnowledge: 5,
        overall: 5,
      }),
    ).toEqual([]);
  });

  it("names every invalid rating", () => {
    const problems = validateRatings({
      professionalism: 0,
      punctuality: 6,
      communication: 3.5,
      languageSkill: 4,
      localKnowledge: 5,
      overall: 5,
    });
    expect(problems.sort()).toEqual(["communication", "professionalism", "punctuality"]);
  });
});

describe("averageOf", () => {
  it("returns null without reviews", () => {
    expect(averageOf([])).toBeNull();
  });

  it("rounds to one decimal", () => {
    expect(averageOf([{ overall: 4 }, { overall: 5 }, { overall: 4 }])).toBe(4.3);
  });
});
