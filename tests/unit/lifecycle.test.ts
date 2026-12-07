import { describe, expect, it } from "vitest";
import {
  ASSIGNMENT_TRANSITIONS,
  OFFER_TRANSITIONS,
  canTransition,
  isAssignmentBusy,
  offerIsActionable,
  offerIsExpired,
} from "@/lib/domain/lifecycle";

const future = new Date("2027-01-01T00:00:00.000Z");
const past = new Date("2026-01-01T00:00:00.000Z");

describe("transition maps", () => {
  it("allows a sent offer to be accepted", () => {
    expect(canTransition(OFFER_TRANSITIONS, "SENT", "ACCEPTED")).toBe(true);
    expect(canTransition(OFFER_TRANSITIONS, "ACCEPTED", "SENT")).toBe(false);
  });

  it("does not let a completed assignment change state", () => {
    expect(canTransition(ASSIGNMENT_TRANSITIONS, "COMPLETED", "CANCELLED")).toBe(false);
  });

  it("allows a confirmed assignment to be completed or disputed", () => {
    expect(canTransition(ASSIGNMENT_TRANSITIONS, "CONFIRMED", "COMPLETED")).toBe(true);
    expect(canTransition(ASSIGNMENT_TRANSITIONS, "CONFIRMED", "DISPUTED")).toBe(true);
  });
});

describe("offerIsActionable", () => {
  it("accepts only sent or viewed, unexpired offers", () => {
    expect(offerIsActionable("SENT", future)).toBe(true);
    expect(offerIsActionable("VIEWED", future)).toBe(true);
    expect(offerIsActionable("DRAFT", future)).toBe(false);
    expect(offerIsActionable("ACCEPTED", future)).toBe(false);
    expect(offerIsActionable("SENT", past)).toBe(false);
  });

  it("reports expiry separately", () => {
    expect(offerIsExpired("SENT", past)).toBe(true);
    expect(offerIsExpired("SENT", future)).toBe(false);
    expect(offerIsExpired("DRAFT", past)).toBe(false);
  });
});

describe("isAssignmentBusy", () => {
  it("counts accepted, confirmed, in-progress and completed assignments as busy", () => {
    expect(isAssignmentBusy("CONFIRMED")).toBe(true);
    expect(isAssignmentBusy("IN_PROGRESS")).toBe(true);
    expect(isAssignmentBusy("COMPLETED")).toBe(true);
    expect(isAssignmentBusy("CANCELLED")).toBe(false);
    expect(isAssignmentBusy("DECLINED")).toBe(false);
  });
});
