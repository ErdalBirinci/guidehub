import { describe, expect, it } from "vitest";
import { buildMonthCalendar, findConflicts, resolveAvailability } from "@/lib/domain/availability";

const utc = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const cellFor = (cells: ReturnType<typeof buildMonthCalendar>, day: Date) =>
  cells.find((cell) => cell.date?.getTime() === day.getTime());

describe("resolveAvailability", () => {
  it("returns FREE for an explicit available block", () => {
    const result = resolveAvailability({
      start: utc("2026-03-10"),
      end: utc("2026-03-12"),
      blocks: [{ startDate: utc("2026-03-09"), endDate: utc("2026-03-13"), type: "AVAILABLE" }],
      rules: [],
      assignments: [],
    });
    expect(result).toEqual({ available: true, reason: "FREE" });
  });

  it("prioritises confirmed assignments over everything else", () => {
    const result = resolveAvailability({
      start: utc("2026-03-10"),
      end: utc("2026-03-12"),
      blocks: [{ startDate: utc("2026-03-09"), endDate: utc("2026-03-13"), type: "AVAILABLE" }],
      rules: [],
      assignments: [{ startDate: utc("2026-03-12"), endDate: utc("2026-03-14") }],
    });
    expect(result).toEqual({ available: false, reason: "ASSIGNMENT" });
  });

  it("lets an unavailable block override an available one", () => {
    const result = resolveAvailability({
      start: utc("2026-03-10"),
      end: utc("2026-03-12"),
      blocks: [
        { startDate: utc("2026-03-09"), endDate: utc("2026-03-13"), type: "AVAILABLE" },
        { startDate: utc("2026-03-11"), endDate: utc("2026-03-11"), type: "UNAVAILABLE" },
      ],
      rules: [],
      assignments: [],
    });
    expect(result).toEqual({ available: false, reason: "BLOCKED" });
  });

  it("walks weekly rules and blocks unavailable weekdays", () => {
    // 2026-01-05 is a Monday (weekday 1); 2026-01-06 is a Tuesday.
    const result = resolveAvailability({
      start: utc("2026-01-05"),
      end: utc("2026-01-06"),
      blocks: [],
      rules: [{ weekday: 1, type: "UNAVAILABLE" }],
      assignments: [],
    });
    expect(result).toEqual({ available: false, reason: "BLOCKED" });
  });

  it("returns FREE when every day is allowed by weekly rules", () => {
    const result = resolveAvailability({
      start: utc("2026-01-05"),
      end: utc("2026-01-06"),
      blocks: [],
      rules: [
        { weekday: 1, type: "AVAILABLE" },
        { weekday: 2, type: "AVAILABLE" },
      ],
      assignments: [],
    });
    expect(result).toEqual({ available: true, reason: "FREE" });
  });

  it("never treats missing availability data as available", () => {
    const result = resolveAvailability({
      start: utc("2026-01-05"),
      end: utc("2026-01-06"),
      blocks: [],
      rules: [],
      assignments: [],
    });
    expect(result).toEqual({ available: false, reason: "UNKNOWN" });
  });

  it("rejects a reversed date range", () => {
    const result = resolveAvailability({
      start: utc("2026-01-10"),
      end: utc("2026-01-05"),
      blocks: [],
      rules: [],
      assignments: [],
    });
    expect(result).toEqual({ available: false, reason: "UNKNOWN" });
  });
});

describe("buildMonthCalendar", () => {
  it("lays out the month with leading blanks", () => {
    // 2026-03-01 is a Sunday, so a Monday-first grid starts with six blanks.
    const cells = buildMonthCalendar({
      monthStart: utc("2026-03-01"),
      assignments: [],
      blocks: [],
      rules: [],
    });

    expect(cells.filter((cell) => cell.date === null)).toHaveLength(6);
    expect(cells).toHaveLength(6 + 31);
    expect(cells.at(-1)?.date?.getTime()).toBe(utc("2026-03-31").getTime());
  });

  it("marks explicit unavailable and available blocks", () => {
    const cells = buildMonthCalendar({
      monthStart: utc("2026-03-01"),
      assignments: [],
      blocks: [
        { startDate: utc("2026-03-11"), endDate: utc("2026-03-11"), type: "UNAVAILABLE" },
        { startDate: utc("2026-03-12"), endDate: utc("2026-03-12"), type: "AVAILABLE" },
      ],
      rules: [],
    });

    expect(cellFor(cells, utc("2026-03-11"))?.status).toBe("UNAVAILABLE");
    expect(cellFor(cells, utc("2026-03-12"))?.status).toBe("AVAILABLE");
    expect(cellFor(cells, utc("2026-03-13"))?.status).toBe("UNKNOWN");
  });

  it("marks weekly rule days that have no explicit block", () => {
    const cells = buildMonthCalendar({
      monthStart: utc("2026-01-01"),
      assignments: [],
      blocks: [],
      rules: [
        { weekday: 1, type: "UNAVAILABLE" },
        { weekday: 2, type: "AVAILABLE" },
      ],
    });

    // 2026-01-05 is a Monday, 2026-01-06 a Tuesday.
    expect(cellFor(cells, utc("2026-01-05"))?.status).toBe("RULE_UNAVAILABLE");
    expect(cellFor(cells, utc("2026-01-06"))?.status).toBe("RULE_AVAILABLE");
  });

  it("keeps assignments and blocks ahead of weekly rules", () => {
    const cells = buildMonthCalendar({
      monthStart: utc("2026-01-01"),
      assignments: [{ startDate: utc("2026-01-05"), endDate: utc("2026-01-05") }],
      blocks: [
        { startDate: utc("2026-01-05"), endDate: utc("2026-01-05"), type: "UNAVAILABLE" },
        { startDate: utc("2026-01-06"), endDate: utc("2026-01-06"), type: "UNAVAILABLE" },
      ],
      rules: [
        { weekday: 1, type: "AVAILABLE" },
        { weekday: 2, type: "AVAILABLE" },
      ],
    });

    expect(cellFor(cells, utc("2026-01-05"))?.status).toBe("ASSIGNMENT");
    expect(cellFor(cells, utc("2026-01-06"))?.status).toBe("UNAVAILABLE");
  });
});

describe("findConflicts", () => {
  it("returns every overlapping range including touching days", () => {
    const conflicts = findConflicts(
      [
        { startDate: utc("2026-05-01"), endDate: utc("2026-05-03") },
        { startDate: utc("2026-05-04"), endDate: utc("2026-05-06") },
        { startDate: utc("2026-05-10"), endDate: utc("2026-05-12") },
      ],
      utc("2026-05-03"),
      utc("2026-05-04"),
    );
    expect(conflicts).toHaveLength(2);
  });
});
