import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { PrismaClient } from "@prisma/client";
import { buildMonthCalendar } from "@/lib/domain/availability";
import {
  busyAssignmentRanges,
  busyRangesForGuide,
  guideAvailabilityVerdict,
} from "@/lib/queries/availability";
import { searchGuides } from "@/lib/queries/guides";

/**
 * Regression: availability must be derived through the real search query path
 * (Prisma include -> busy assignment ranges -> availabilityRatio), so a guide
 * whose assignment is COMPLETED but still in the future stays busy for those
 * dates. Using only the date-overlap helper would not catch a query that drops
 * COMPLETED assignments.
 */

const prisma = new PrismaClient();
const DAY = 86_400_000;
const iso = (date: Date) => date.toISOString().slice(0, 10);
const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const displayName = `Availability Regression ${suffix}`;

const startBase = new Date(Date.now() + 400 * DAY);
// Mid-month so the whole 3-day range stays inside one calendar month.
const startDate = new Date(Date.UTC(startBase.getUTCFullYear(), startBase.getUTCMonth(), 10));
const endDate = new Date(startDate.getTime() + 2 * DAY);

let userId: string | null = null;
let guideProfileId: string | null = null;
let assignmentId: string | null = null;

beforeAll(async () => {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required for integration tests (set it in .env)");
  }

  const agency = await prisma.agency.findFirstOrThrow({
    where: { deletedAt: null },
    include: { members: { where: { role: "OWNER" }, select: { userId: true }, take: 1 } },
  });
  const city = await prisma.city.findFirstOrThrow({ where: { isActive: true } });
  const ownerId = agency.members[0]?.userId ?? agency.ownerUserId;

  const user = await prisma.user.create({
    data: {
      email: `availability-regression-${suffix}@guidehub.test`,
      passwordHash: "integration-test-not-a-login",
      role: "GUIDE",
      firstName: "Availability",
      lastName: "Regression",
      emailVerifiedAt: new Date(),
    },
  });
  userId = user.id;

  const profile = await prisma.guideProfile.create({
    data: {
      userId: user.id,
      displayName,
      headline: "Integration fixture",
      guideType: "LICENSED_GUIDE",
      dailyRateCents: 30000,
      baseCityId: city.id,
      isPublic: true,
      visibleInSearch: true,
      verificationStatus: "APPROVED",
      bio: "Temporary guide profile created by the availability integration test.",
    },
  });
  guideProfileId = profile.id;

  const offer = await prisma.offer.create({
    data: {
      agencyId: agency.id,
      guideProfileId: profile.id,
      createdById: ownerId,
      destinationCityId: city.id,
      startDate,
      endDate,
      dailyRateCents: 30000,
      totalAmountCents: 90000,
      serviceDescription: "Three-day assignment used by the availability regression test.",
      expiresAt: new Date(Date.now() + 30 * DAY),
      status: "ACCEPTED",
      sentAt: new Date(),
      respondedAt: new Date(),
    },
  });

  const assignment = await prisma.assignment.create({
    data: {
      offerId: offer.id,
      agencyId: agency.id,
      guideProfileId: profile.id,
      startDate,
      endDate,
      dailyRateCents: 30000,
      totalAmountCents: 90000,
      status: "COMPLETED",
      acceptedAt: new Date(),
      confirmedAt: new Date(),
      completedAt: new Date(),
    },
  });
  assignmentId = assignment.id;
});

afterAll(async () => {
  if (guideProfileId) {
    await prisma.assignment.deleteMany({ where: { guideProfileId } });
    await prisma.offer.deleteMany({ where: { guideProfileId } });
    await prisma.guideProfile.deleteMany({ where: { id: guideProfileId } });
  }
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
  await prisma.$disconnect();
});

const dates = { startDate: iso(startDate), endDate: iso(endDate), q: displayName };

describe.sequential("availability regression", () => {
  it("reads the completed assignment through the search query and marks the dates busy", async () => {
    const result = await searchGuides(dates, "en");
    const guide = result.items.find((item) => item.id === guideProfileId);

    expect(guide).toBeDefined();
    expect(guide?.availableForDates).toBe(false);
  });

  it("excludes the guide from availability-filtered search for overlapping dates", async () => {
    const result = await searchGuides({ ...dates, availableOnly: true }, "en");

    expect(result.items.some((item) => item.id === guideProfileId)).toBe(false);
  });

  it("marks the completed assignment as busy in the guide availability calendar", async () => {
    const assignments = await prisma.assignment.findMany({
      where: {
        guideProfileId: guideProfileId as string,
        ...busyAssignmentRanges.where,
        endDate: { gte: startDate },
        startDate: { lte: endDate },
      },
      select: { startDate: true, endDate: true },
    });

    const cells = buildMonthCalendar({
      monthStart: new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), 1)),
      assignments,
      blocks: [],
      rules: [],
    });

    expect(cells.filter((cell) => cell.status === "ASSIGNMENT")).toHaveLength(3);
  });

  it("marks the completed assignment as unavailable in the agency compare view", async () => {
    const record = await prisma.guideProfile.findUniqueOrThrow({
      where: { id: guideProfileId as string },
      include: { availability: true, availabilityRules: true, assignments: busyAssignmentRanges },
    });

    const verdict = guideAvailabilityVerdict(record, startDate, endDate);

    expect(verdict.available).toBe(false);
    expect(verdict.reason).toBe("ASSIGNMENT");
  });

  it("derives busy ranges for the opportunity list and detail from the completed assignment", async () => {
    const record = await prisma.guideProfile.findUniqueOrThrow({
      where: { id: guideProfileId as string },
      include: { availability: true, assignments: busyAssignmentRanges },
    });

    const ranges = busyRangesForGuide(record);

    expect(ranges).toContainEqual({ start: startDate, end: endDate });
  });

  it("lists the guide again when the assignment is cancelled", async () => {
    await prisma.assignment.update({
      where: { id: assignmentId as string },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });

    const result = await searchGuides({ ...dates, availableOnly: true }, "en");
    const guide = result.items.find((item) => item.id === guideProfileId);

    expect(guide).toBeDefined();
    expect(guide?.availableForDates).toBe(true);
  });
});
