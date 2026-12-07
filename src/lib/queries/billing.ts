import "server-only";
import { prisma } from "@/lib/db";
import { entitlementsFromPlan, applicationAllowance, startOfBillingMonth } from "@/lib/domain/entitlements";

export async function getGuideSubscription(userId: string) {
  return prisma.subscription.findFirst({
    where: { userId, status: { in: ["ACTIVE", "TRIALING", "PAST_DUE"] } },
    include: { plan: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function getAgencySubscription(agencyId: string) {
  return prisma.subscription.findFirst({
    where: { agencyId, status: { in: ["ACTIVE", "TRIALING", "PAST_DUE"] } },
    include: { plan: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function getGuideBilling(userId: string, guideProfileId: string) {
  const [subscription, starter, usedThisMonth, invoices, applicationsThisMonth] = await Promise.all([
    getGuideSubscription(userId),
    prisma.subscriptionPlan.findUnique({ where: { code: "guide_starter" } }),
    prisma.application.count({
      where: { guideProfileId, createdAt: { gte: startOfBillingMonth() } },
    }),
    prisma.invoice.findMany({ where: { userId }, orderBy: { issuedAt: "desc" }, take: 12 }),
    prisma.application.count({
      where: { guideProfileId, createdAt: { gte: startOfBillingMonth() } },
    }),
  ]);

  const plan = subscription?.plan ?? starter;
  const entitlements = plan
    ? entitlementsFromPlan(plan, { promoGrant: subscription?.promoGrant ?? false, promoWaivedPrice: subscription?.promoGrant ?? false })
    : null;
  const allowance = applicationAllowance(entitlements ? entitlements.applicationLimit : 0, applicationsThisMonth);

  return {
    subscription,
    plan,
    entitlements,
    usedThisMonth,
    allowance,
    invoices,
  };
}

export async function getAgencyBilling(agencyId: string, userId: string) {
  const [subscription, standard, invoices, commissionEntries] = await Promise.all([
    getAgencySubscription(agencyId),
    prisma.subscriptionPlan.findUnique({ where: { code: "agency_standard" } }),
    prisma.invoice.findMany({ where: { userId }, orderBy: { issuedAt: "desc" }, take: 12 }),
    prisma.commissionLedgerEntry.findMany({ where: { agencyId }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const plan = subscription?.plan ?? standard;
  return {
    subscription,
    plan,
    entitlements: plan ? entitlementsFromPlan(plan) : null,
    invoices,
    commissionEntries,
  };
}

/** Commission rate in force for an agency at this moment (basis points). */
export async function resolveAgencyCommissionRate(agencyId: string): Promise<{ rateBp: number; planCode: string }> {
  const subscription = await getAgencySubscription(agencyId);
  const plan =
    subscription?.plan ?? (await prisma.subscriptionPlan.findUnique({ where: { code: "agency_standard" } }));
  return {
    rateBp: plan?.commissionRateBp ?? 1500,
    planCode: plan?.code ?? "agency_standard",
  };
}
