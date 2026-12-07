import { describe, expect, it } from "vitest";
import { centsToEuroString, formatMoney, parseEuroToCents, roundHalfUp, totalForRange } from "@/lib/money";

describe("parseEuroToCents", () => {
  it("parses dotted and comma decimal input", () => {
    expect(parseEuroToCents("1250.50")).toBe(125_050);
    expect(parseEuroToCents("1250,50")).toBe(125_050);
  });

  it("parses thousands separators in both conventions", () => {
    expect(parseEuroToCents("1.250,50")).toBe(125_050);
    expect(parseEuroToCents("1,250.50")).toBe(125_050);
  });

  it("ignores a currency symbol and whitespace", () => {
    expect(parseEuroToCents(" € 320 ")).toBe(32_000);
  });

  it("rejects invalid, negative and over-precise input", () => {
    expect(parseEuroToCents("abc")).toBeNull();
    expect(parseEuroToCents("")).toBeNull();
    expect(parseEuroToCents("-5")).toBeNull();
    expect(parseEuroToCents("12.345")).toBeNull();
  });
});

describe("formatMoney", () => {
  it("formats integer cents without decimals when whole", () => {
    expect(formatMoney(120_000, "en")).toContain("1,200");
    expect(formatMoney(120_000, "tr")).toContain("1.200");
  });

  it("keeps cents when present", () => {
    expect(formatMoney(120_050, "en")).toContain("1,200.5");
  });
});

describe("totals and rounding", () => {
  it("multiplies a daily rate by whole days, never below one", () => {
    expect(totalForRange(30_000, 3)).toBe(90_000);
    expect(totalForRange(30_000, 0)).toBe(30_000);
    expect(totalForRange(30_000, 2.9)).toBe(60_000);
  });

  it("rounds half up to the nearest euro", () => {
    expect(roundHalfUp(12_345)).toBe(12_300);
    expect(roundHalfUp(12_350)).toBe(12_400);
  });

  it("renders a clean euro string", () => {
    expect(centsToEuroString(32_000)).toBe("320");
    expect(centsToEuroString(32_050)).toBe("320.50");
  });
});
