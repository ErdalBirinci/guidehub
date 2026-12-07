/** Date helpers. All calendar dates are handled as UTC midnights. */

export const MS_PER_DAY = 86_400_000;

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function parseDateOnly(value: string | null | undefined): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (
    date.getUTCFullYear() !== Number(y) ||
    date.getUTCMonth() !== Number(m) - 1 ||
    date.getUTCDate() !== Number(d)
  ) {
    return null;
  }
  return date;
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

/** Inclusive day count between two calendar dates (same day = 1). */
export function inclusiveDays(start: Date, end: Date): number {
  return Math.floor((startOfUtcDay(end).getTime() - startOfUtcDay(start).getTime()) / MS_PER_DAY) + 1;
}

export function rangesOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return startOfUtcDay(aStart) <= startOfUtcDay(bEnd) && startOfUtcDay(bStart) <= startOfUtcDay(aEnd);
}

export function eachDay(start: Date, end: Date): Date[] {
  const days: Date[] = [];
  let cursor = startOfUtcDay(start);
  const last = startOfUtcDay(end);
  while (cursor <= last && days.length < 400) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return days;
}

export function weekdayUtc(date: Date): number {
  return startOfUtcDay(date).getUTCDay();
}

export function formatDate(date: Date | string | null | undefined, locale: string): string {
  if (!date) return "—";
  const value = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : "en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(value);
}

export function formatDateTime(date: Date | string | null | undefined, locale: string): string {
  if (!date) return "—";
  const value = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : "en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

export function formatDateRange(start: Date, end: Date, locale: string): string {
  return `${formatDate(start, locale)} – ${formatDate(end, locale)}`;
}

export function daysUntil(date: Date, now: Date = new Date()): number {
  return Math.ceil((startOfUtcDay(date).getTime() - startOfUtcDay(now).getTime()) / MS_PER_DAY);
}

export function isPast(date: Date, now: Date = new Date()): boolean {
  return date.getTime() < now.getTime();
}

export function todayUtc(): Date {
  return startOfUtcDay(new Date());
}
