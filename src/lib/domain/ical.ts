const DAY_MS = 86_400_000;

export type IcalRange = { start: Date; end: Date };

const escapeText = (value: string): string =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");

const pad = (value: number): string => String(value).padStart(2, "0");

/** YYYYMMDD in UTC, the all-day DATE form used by DTSTART/DTEND. */
const dateOnly = (date: Date): string =>
  `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`;

/** YYYYMMDDTHHMMSSZ in UTC, the UTC date-time form used by DTSTAMP. */
const stamp = (date: Date): string =>
  `${dateOnly(date)}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;

const addDays = (date: Date, days: number): Date => new Date(date.getTime() + days * DAY_MS);

/** Sort and merge overlapping or adjacent inclusive ranges. */
function mergeRanges(ranges: IcalRange[]): IcalRange[] {
  const sorted = ranges
    .filter((range) => range.end.getTime() >= range.start.getTime())
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const merged: IcalRange[] = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.start.getTime() <= addDays(last.end, 1).getTime()) {
      if (range.end.getTime() > last.end.getTime()) last.end = range.end;
    } else {
      merged.push({ start: range.start, end: range.end });
    }
  }
  return merged;
}

/**
 * Public busy-period feed. Each range becomes one all-day VEVENT; DTEND is
 * exclusive, so the event ends on the day after the inclusive end date.
 */
export function buildAvailabilityCalendar(params: {
  guideId: string;
  calendarName: string;
  ranges: IcalRange[];
  summary?: string;
  now?: Date;
}): string {
  const now = params.now ?? new Date();
  const summary = escapeText(params.summary ?? "Unavailable");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GuideHub//Guide Availability//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(params.calendarName)}`,
  ];

  for (const range of mergeRanges(params.ranges)) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${params.guideId}-${dateOnly(range.start)}-${dateOnly(range.end)}@guidehub.fi`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${dateOnly(range.start)}`,
      `DTEND;VALUE=DATE:${dateOnly(addDays(range.end, 1))}`,
      `SUMMARY:${summary}`,
      "TRANSP:OPAQUE",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");

  return `${lines.join("\r\n")}\r\n`;
}
