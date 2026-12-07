import { parseDateOnly } from "@/lib/dates";

export type RawSearchParams = Record<string, string | string[] | undefined>;

export function firstParam(params: RawSearchParams, key: string): string | undefined {
  const value = params[key];
  if (Array.isArray(value)) return value[0];
  return value ?? undefined;
}

export function allParams(params: RawSearchParams, key: string): string[] {
  const value = params[key];
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

export function numberParam(params: RawSearchParams, key: string): number | undefined {
  const raw = firstParam(params, key);
  if (!raw) return undefined;
  const value = Number(raw.replace(",", "."));
  return Number.isFinite(value) ? value : undefined;
}

export function booleanParam(params: RawSearchParams, key: string): boolean {
  return firstParam(params, key) === "1" || firstParam(params, key) === "true";
}

/** Parse a date-only query parameter into a UTC date at start or end of day. */
export function endOfDayRange(value: string, mode: "start" | "end"): Date | null {
  const date = parseDateOnly(value);
  if (!date) return null;
  return mode === "end" ? new Date(date.getTime() + 86_400_000 - 1) : date;
}

export function buildQueryString(base: Record<string, string | string[] | undefined>, override?: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(base)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, item);
    } else {
      params.set(key, value);
    }
  }
  if (override) {
    for (const [key, value] of Object.entries(override)) {
      params.delete(key);
      if (value !== undefined) params.set(key, String(value));
    }
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}
