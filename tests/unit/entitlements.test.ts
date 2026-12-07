import { describe, expect, it } from "vitest";
import {
  applicationAllowance,
  assertSubscriptionAccountType,
  entitlementsFromPlan,
} from "@/lib/domain/entitlements";

const plan = {
  code: "agency_pro",
  nameEn: "Agency Pro",
  nameTr: "Acente Pro",
  applicationLimit: 3,
  messagingLimit: 100,
  featuredPlacement: true,
  prioritySupport: true,
  commissionRateBp: 1000,
  priceMonthlyCents: 4900,
};

describe("applicationAllowance", () => {
  it("treats a null limit as unlimited", () => {
    expect(applicationAllowance(null, 500)).toEqual({ allowed: true, remaining: null });
  });

  it("reports remaining applications", () => {
    expect(applicationAllowance(3, 1)).toEqual({ allowed: true, remaining: 2 });
  });

  it("blocks once the limit is reached and never goes negative", () => {
    expect(applicationAllowance(3, 3)).toEqual({ allowed: false, remaining: 0 });
    expect(applicationAllowance(3, 7)).toEqual({ allowed: false, remaining: 0 });
  });
});

describe("entitlementsFromPlan", () => {
  it("maps plan limits and paid status", () => {
    const result = entitlementsFromPlan(plan);
    expect(result.applicationLimit).toBe(3);
    expect(result.isPaid).toBe(true);
    expect(result.priceMonthlyCents).toBe(4900);
    expect(result.promoGrant).toBe(false);
  });

  it("waives the price for a promotional grant but keeps the limits", () => {
    const result = entitlementsFromPlan(plan, { promoGrant: true, promoWaivedPrice: true });
    expect(result.priceMonthlyCents).toBe(0);
    expect(result.isPaid).toBe(false);
    expect(result.promoGrant).toBe(true);
    expect(result.commissionRateBp).toBe(1000);
  });
});

describe("assertSubscriptionAccountType", () => {
  it("accepts a plan only for the matching account type", () => {
    expect(
      assertSubscriptionAccountType({ audience: "GUIDE", hasGuideProfile: true, hasAgency: false }),
    ).toBe(true);
    expect(
      assertSubscriptionAccountType({ audience: "GUIDE", hasGuideProfile: true, hasAgency: true }),
    ).toBe(false);
    expect(
      assertSubscriptionAccountType({ audience: "AGENCY", hasGuideProfile: false, hasAgency: true }),
    ).toBe(true);
    expect(
      assertSubscriptionAccountType({ audience: "AGENCY", hasGuideProfile: true, hasAgency: false }),
    ).toBe(false);
  });
});
