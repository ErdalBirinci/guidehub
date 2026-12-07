import { describe, expect, it } from "vitest";
import { buildAvailabilityCalendar } from "@/lib/domain/ical";

const utc = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const build = (overrides: Partial<Parameters<typeof buildAvailabilityCalendar>[0]> = {}) =>
  buildAvailabilityCalendar({
    guideId: "guide-1",
    calendarName: "Aino Virtanen — GuideHub availability",
    now: utc("2026-03-01"),
    ranges: [],
    ...overrides,
  });

describe("buildAvailabilityCalendar", () => {
  it("renders one all-day event per busy range", () => {
    const ics = build({
      ranges: [
        { start: utc("2026-03-10"), end: utc("2026-03-12") },
        { start: utc("2026-03-20"), end: utc("2026-03-21") },
      ],
    });

    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.match(/END:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain("DTSTART;VALUE=DATE:20260310");
    expect(ics).toContain("DTSTART;VALUE=DATE:20260320");
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics).toContain("VERSION:2.0");
  });

  it("uses an exclusive DTEND on the day after the inclusive end date", () => {
    const ics = build({
      ranges: [{ start: utc("2026-03-10"), end: utc("2026-03-12") }],
    });

    expect(ics).toContain("DTSTART;VALUE=DATE:20260310");
    expect(ics).toContain("DTEND;VALUE=DATE:20260313");
  });

  it("escapes commas, semicolons, backslashes and newlines", () => {
    const ics = build({
      calendarName: "Aino, Virtanen; availability",
      summary: "Tour, day; 50% \\ back\nline",
      ranges: [{ start: utc("2026-03-10"), end: utc("2026-03-10") }],
    });

    expect(ics).toContain("X-WR-CALNAME:Aino\\, Virtanen\\; availability");
    expect(ics).toContain("SUMMARY:Tour\\, day\\; 50% \\\\ back\\nline");
  });

  it("merges duplicate and overlapping ranges into one event", () => {
    const ics = build({
      ranges: [
        { start: utc("2026-03-10"), end: utc("2026-03-11") },
        { start: utc("2026-03-11"), end: utc("2026-03-12") },
      ],
    });

    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain("DTEND;VALUE=DATE:20260313");
  });

  it("uses CRLF line endings only", () => {
    const ics = build({ ranges: [{ start: utc("2026-03-10"), end: utc("2026-03-12") }] });

    expect(ics.endsWith("\r\n")).toBe(true);
    expect(/(?<!\r)\n/.test(ics)).toBe(false);
  });
});
