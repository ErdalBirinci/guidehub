import type { SubscriptionPlan } from "@prisma/client";

export type Entitlements = {
  planCode: string;
  planNameEn: string;
  planNameTr: string;
  applicationLimit: number | null;
  messagingLimit: number | null;
  featuredPlacement: boolean;
  prioritySupport: boolean;
  commissionRateBp: number | null;
  priceMonthlyCents: number;
  isPaid: boolean;
  promoGrant: boolean;
};

export function entitlementsFromPlan(
  plan: Pick<
    SubscriptionPlan,
    | "code"
    | "nameEn"
    | "nameTr"
    | "applicationLimit"
    | "messagingLimit"
    | "featuredPlacement"
    | "prioritySupport"
    | "commissionRateBp"
    | "priceMonthlyCents"
  >,
  options?: { promoGrant?: boolean; promoWaivedPrice?: boolean },
): Entitlements {
  const promoGrant = options?.promoGrant ?? false;
  return {
    planCode: plan.code,
    planNameEn: plan.nameEn,
    planNameTr: plan.nameTr,
    applicationLimit: plan.applicationLimit,
    messagingLimit: plan.messagingLimit,
    featuredPlacement: plan.featuredPlacement,
    prioritySupport: plan.prioritySupport,
    commissionRateBp: plan.commissionRateBp,
    priceMonthlyCents: options?.promoWaivedPrice ? 0 : plan.priceMonthlyCents,
    isPaid: !options?.promoWaivedPrice && plan.priceMonthlyCents > 0,
    promoGrant,
  };
}

export function applicationAllowance(
  limit: number | null,
  usedThisMonth: number,
): { allowed: boolean; remaining: number | null } {
  if (limit === null) return { allowed: true, remaining: null };
  const remaining = Math.max(0, limit - usedThisMonth);
  return { allowed: remaining > 0, remaining };
}

export function startOfBillingMonth(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** Guard: a subscription must match the account type it belongs to. */
export function assertSubscriptionAccountType(params: {
  audience: "GUIDE" | "AGENCY";
  hasGuideProfile: boolean;
  hasAgency: boolean;
}): boolean {
  if (params.audience === "GUIDE") return params.hasGuideProfile && !params.hasAgency;
  return params.hasAgency && !params.hasGuideProfile;
}
