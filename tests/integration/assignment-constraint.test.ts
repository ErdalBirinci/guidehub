import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { PrismaClient } from "@prisma/client";

/**
 * Database-level guarantee: two busy assignments for the same guide cannot
 * overlap, independent of the application conflict checks. COMPLETED rows from
 * before the constraint are tolerated; see the migration for the rationale.
 */

const prisma = new PrismaClient();
const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const startDate = day("2035-06-01");
const endDate = day("2035-06-03");
const overlappingStart = day("2035-06-02");
const overlappingEnd = day("2035-06-04");

let userId: string | null = null;
let guideProfileId: string | null = null;
let agencyId: string | null = null;
let ownerId: string | null = null;
let cityId: string | null = null;

async function createOffer(description: string) {
  return prisma.offer.create({
    data: {
      agencyId: agencyId as string,
      guideProfileId: guideProfileId as string,
      createdById: ownerId as string,
      destinationCityId: cityId as string,
      startDate,
      endDate,
      dailyRateCents: 25000,
      totalAmountCents: 75000,
      serviceDescription: description,
      expiresAt: new Date(Date.now() + 30 * 86_400_000),
      status: "ACCEPTED",
      sentAt: new Date(),
      respondedAt: new Date(),
    },
  });
}

beforeAll(async () => {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required for integration tests (set it in .env)");
  }

  const agency = await prisma.agency.findFirstOrThrow({
    where: { deletedAt: null },
    include: { members: { where: { role: "OWNER" }, select: { userId: true }, take: 1 } },
  });
  const city = await prisma.city.findFirstOrThrow({ where: { isActive: true } });
  agencyId = agency.id;
  ownerId = agency.members[0]?.userId ?? agency.ownerUserId;
  cityId = city.id;

  const user = await prisma.user.create({
    data: {
      email: `assignment-constraint-${suffix}@guidehub.test`,
      passwordHash: "integration-test-not-a-login",
      role: "GUIDE",
      firstName: "Constraint",
      lastName: "Fixture",
      emailVerifiedAt: new Date(),
    },
  });
  userId = user.id;

  const profile = await prisma.guideProfile.create({
    data: {
      userId: user.id,
      displayName: `Assignment Constraint ${suffix}`,
      headline: "Integration fixture",
      guideType: "LICENSED_GUIDE",
      dailyRateCents: 25000,
      baseCityId: city.id,
      isPublic: true,
      visibleInSearch: true,
      verificationStatus: "APPROVED",
      bio: "Temporary guide profile created by the assignment constraint test.",
    },
  });
  guideProfileId = profile.id;

  const offer = await createOffer("Baseline busy assignment.");
  await prisma.assignment.create({
    data: {
      offerId: offer.id,
      agencyId: agency.id,
      guideProfileId: profile.id,
      startDate,
      endDate,
      dailyRateCents: 25000,
      totalAmountCents: 75000,
      status: "CONFIRMED",
      acceptedAt: new Date(),
      confirmedAt: new Date(),
    },
  });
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

describe("assignment overlap constraint", () => {
  it("exists on the Assignment table", async () => {
    const rows = await prisma.$queryRaw<{ conname: string }[]>`
      SELECT conname FROM pg_constraint WHERE conname = 'assignment_no_overlap'
    `;
    expect(rows).toHaveLength(1);
  });

  it("rejects a second busy assignment overlapping the first", async () => {
    const offer = await createOffer("Overlapping busy assignment.");

    let message = "";
    try {
      await prisma.assignment.create({
        data: {
          offerId: offer.id,
          agencyId: agencyId as string,
          guideProfileId: guideProfileId as string,
          startDate: overlappingStart,
          endDate: overlappingEnd,
          dailyRateCents: 25000,
          totalAmountCents: 75000,
          status: "CONFIRMED",
          acceptedAt: new Date(),
          confirmedAt: new Date(),
        },
      });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toMatch(/assignment_overlap|assignment_no_overlap|exclusion constraint/i);
  });

  it("allows a cancelled assignment to overlap", async () => {
    const offer = await createOffer("Cancelled overlapping assignment.");

    const assignment = await prisma.assignment.create({
      data: {
        offerId: offer.id,
        agencyId: agencyId as string,
        guideProfileId: guideProfileId as string,
        startDate: overlappingStart,
        endDate: overlappingEnd,
        dailyRateCents: 25000,
        totalAmountCents: 75000,
        status: "CANCELLED",
        acceptedAt: new Date(),
        cancelledAt: new Date(),
        cancellationReason: "Integration test: cancelled rows must not hold the calendar.",
      },
    });

    expect(assignment.status).toBe("CANCELLED");
  });

  it("blocks a new assignment that overlaps an already completed one", async () => {
    await prisma.assignment.updateMany({
      where: { guideProfileId: guideProfileId as string, status: "CONFIRMED" },
      data: { status: "COMPLETED", completedAt: new Date() },
    });

    const offer = await createOffer("Overlap with a completed assignment.");

    let message = "";
    try {
      await prisma.assignment.create({
        data: {
          offerId: offer.id,
          agencyId: agencyId as string,
          guideProfileId: guideProfileId as string,
          startDate: overlappingStart,
          endDate: overlappingEnd,
          dailyRateCents: 25000,
          totalAmountCents: 75000,
          status: "CONFIRMED",
          acceptedAt: new Date(),
          confirmedAt: new Date(),
        },
      });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toMatch(/assignment_overlap|overlap/i);
  });
});
