import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

/**
 * Platform configuration. Values are stored in PlatformSetting so commercial
 * rules can change without a deployment. Defaults apply when a key is absent.
 */
export const DEFAULT_SETTINGS = {
  "platform.supportEmail": "support@guidehub.fi",
  "platform.supportPhone": "+358 40 000 0000",
  "platform.companyName": "GuideHub Oy",
  "billing.currency": "EUR",
  "billing.gracePeriodDays": 3,
  "billing.vatRateBp": 0,
  "commission.defaultRateBp": 1500,
  "commission.proRateBp": 1000,
  "commission.base": "assignment_total",
  "commission.collection": "manual_invoice",
  "commission.notes":
    "Agency commission is recorded as a ledger entry when an assignment is confirmed. Collection is by manual invoice; GuideHub never collects guide earnings.",
  "matching.weights": {
    destination: 25,
    language: 20,
    availability: 20,
    expertise: 15,
    budget: 10,
    verified: 5,
    reputation: 5,
  },
  "matching.minResultsNotice": true,
  "listings.requireModeration": false,
  "listings.maxOpenPerAgency": 50,
  "listing.durations": [7, 14, 30],
  "messaging.standardAgencyMonthlyLimit": 50,
  "messaging.attachmentMaxMb": 5,
  "guide.verificationRequiredForListing": false,
  "guide.featuredPlacementEnabled": true,
  "promotion.first200.enabled": true,
  "promotion.first200.capacity": 200,
  "promotion.first200.planCode": "guide_pro",
  "promotion.first200.durationDays": 365,
  "promotion.first200.terms":
    "The first 200 registered guides receive Guide Pro free of charge for 12 months from registration. Eligibility is allocated server-side in registration order. No payment method is required during the promotional period.",
  "reviews.guideToAgencyEnabled": true,
  "reviews.minCommentLength": 0,
  "assignments.autoCompleteAfterDays": 14,
  "search.pageSize": 12,
  "auth.maxFailedLogins": 8,
  "auth.lockoutMinutes": 15,
} as const;

export type SettingKey = keyof typeof DEFAULT_SETTINGS;

export async function getSettings(): Promise<Record<SettingKey, unknown>> {
  const rows = await prisma.platformSetting.findMany();
  const result = { ...DEFAULT_SETTINGS } as Record<SettingKey, unknown>;
  for (const row of rows) {
    if (row.key in result) {
      result[row.key as SettingKey] = row.value as unknown;
    }
  }
  return result;
}

export async function getSetting<K extends SettingKey>(key: K): Promise<(typeof DEFAULT_SETTINGS)[K]> {
  const row = await prisma.platformSetting.findUnique({ where: { key } });
  if (!row) return DEFAULT_SETTINGS[key];
  return row.value as (typeof DEFAULT_SETTINGS)[K];
}

export async function setSetting(key: SettingKey, value: Prisma.InputJsonValue, updatedById?: string) {
  await prisma.platformSetting.upsert({
    where: { key },
    create: { key, value, description: key, updatedById },
    update: { value, updatedById },
  });
}

export type MatchingWeights = {
  destination: number;
  language: number;
  availability: number;
  expertise: number;
  budget: number;
  verified: number;
  reputation: number;
};

export async function getMatchingWeights(): Promise<MatchingWeights> {
  const raw = (await getSetting("matching.weights")) as Partial<MatchingWeights> | undefined;
  return { ...(DEFAULT_SETTINGS["matching.weights"] as MatchingWeights), ...(raw ?? {}) };
}
