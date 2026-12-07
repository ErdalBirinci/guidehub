import { prisma } from "@/lib/db";
import { buildAvailabilityCalendar } from "@/lib/domain/ical";
import { busyAssignmentRanges } from "@/lib/queries/availability";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  const guide = await prisma.guideProfile.findFirst({
    where: {
      id,
      isPublic: true,
      visibleInSearch: true,
      user: { status: "ACTIVE", deletedAt: null },
    },
    select: {
      id: true,
      displayName: true,
      availability: {
        where: { type: "UNAVAILABLE" },
        select: { startDate: true, endDate: true },
      },
      assignments: busyAssignmentRanges,
    },
  });

  if (!guide) {
    return new Response("Not found", { status: 404 });
  }

  const body = buildAvailabilityCalendar({
    guideId: guide.id,
    calendarName: `${guide.displayName} — GuideHub availability`,
    ranges: [
      ...guide.availability.map((block) => ({ start: block.startDate, end: block.endDate })),
      ...guide.assignments.map((assignment) => ({
        start: assignment.startDate,
        end: assignment.endDate,
      })),
    ],
  });

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="availability-${guide.id}.ics"`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
