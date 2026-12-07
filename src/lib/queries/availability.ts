import "server-only";
import type { Prisma } from "@prisma/client";
import { BUSY_ASSIGNMENT_STATUSES } from "@/lib/domain/lifecycle";
import { resolveAvailability, type AvailabilityVerdict } from "@/lib/domain/availability";

/**
 * Assignments that occupy a guide's calendar, reduced to the date range that
 * availability displays need. Single source for the busy statuses and fields.
 */
export const busyAssignmentRanges = {
  where: { status: { in: BUSY_ASSIGNMENT_STATUSES } },
  select: { startDate: true, endDate: true },
} satisfies Prisma.GuideProfile$assignmentsArgs;

type GuideAvailabilityRecord = {
  availability: { startDate: Date; endDate: Date; type: "AVAILABLE" | "UNAVAILABLE" }[];
  assignments: { startDate: Date; endDate: Date }[];
};

type GuideAvailabilityWithRules = GuideAvailabilityRecord & {
  availabilityRules: { weekday: number; type: "AVAILABLE" | "UNAVAILABLE" }[];
};

/** Ranges that make a guide unavailable for matching: blocks plus busy assignments. */
export function busyRangesForGuide(record: GuideAvailabilityRecord): { start: Date; end: Date }[] {
  return [
    ...record.availability
      .filter((block) => block.type === "UNAVAILABLE")
      .map((block) => ({ start: block.startDate, end: block.endDate })),
    ...record.assignments.map((assignment) => ({ start: assignment.startDate, end: assignment.endDate })),
  ];
}

/** Availability verdict for a guide record loaded with busy assignment ranges. */
export function guideAvailabilityVerdict(
  record: GuideAvailabilityWithRules,
  start: Date,
  end: Date,
): AvailabilityVerdict {
  return resolveAvailability({
    start,
    end,
    blocks: record.availability,
    rules: record.availabilityRules,
    assignments: record.assignments,
  });
}
