import { describe, expect, it } from "vitest";
import { computeCommission, formatBasisPoints } from "@/lib/domain/commission";

describe("computeCommission", () => {
  it("computes standard 15% agency commission in cents", () => {
    const result = computeCommission({ grossAmountCents: 120_000, rateBp: 1500 });
    expect(result.commissionCents).toBe(18_000);
    expect(result.baseAmountCents).toBe(120_000);
  });

  it("computes the 10% Pro rate", () => {
    expect(computeCommission({ grossAmountCents: 99_900, rateBp: 1000 }).commissionCents).toBe(9_990);
  });

  it("charges nothing at a 0% rate (guide earnings)", () => {
    expect(computeCommission({ grossAmountCents: 250_000, rateBp: 0 }).commissionCents).toBe(0);
  });

  it("rounds half up to the nearest cent", () => {
    // 333 * 1500 / 10000 = 49.95 -> 50
    expect(computeCommission({ grossAmountCents: 333, rateBp: 1500 }).commissionCents).toBe(50);
  });

  it("honours a separate base amount", () => {
    const result = computeCommission({ grossAmountCents: 200_000, baseAmountCents: 150_000, rateBp: 1000 });
    expect(result.commissionCents).toBe(15_000);
    expect(result.grossAmountCents).toBe(200_000);
  });

  it("rejects negative amounts and rates above 100%", () => {
    expect(() => computeCommission({ grossAmountCents: -1, rateBp: 1500 })).toThrow();
    expect(() => computeCommission({ grossAmountCents: 100, rateBp: -10 })).toThrow();
    expect(() => computeCommission({ grossAmountCents: 100, rateBp: 10_001 })).toThrow();
  });
});

describe("formatBasisPoints", () => {
  it("renders whole and fractional percentages", () => {
    expect(formatBasisPoints(1500)).toBe("15%");
    expect(formatBasisPoints(1000)).toBe("10%");
    expect(formatBasisPoints(1250)).toBe("12.50%");
  });
});
