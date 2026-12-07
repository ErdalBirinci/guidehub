/**
 * Money helpers. Amounts are integer minor units (cents). No floating point
 * arithmetic is used for financial values.
 */

export const PLATFORM_CURRENCY = "EUR";

export function formatMoney(cents: number, locale: string, currency = PLATFORM_CURRENCY): string {
  return new Intl.NumberFormat(locale === "tr" ? "tr-TR" : "en-GB", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

/** Parse a user-entered euro amount ("1.250,50" or "1250.50") into cents. */
export function parseEuroToCents(input: string | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  let raw = String(input).trim().replace(/[€\s]/g, "");
  if (!raw) return null;
  const hasComma = raw.includes(",");
  const hasDot = raw.includes(".");
  if (hasComma && hasDot) {
    if (raw.lastIndexOf(",") > raw.lastIndexOf(".")) {
      raw = raw.replace(/\./g, "").replace(",", ".");
    } else {
      raw = raw.replace(/,/g, "");
    }
  } else if (hasComma) {
    raw = raw.replace(",", ".");
  }
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

export function centsToEuroString(cents: number): string {
  return (cents / 100).toFixed(2).replace(/\.00$/, "");
}

/** Total for a day range at a daily rate. */
export function totalForRange(dailyRateCents: number, days: number): number {
  return dailyRateCents * Math.max(1, Math.floor(days));
}

/** Round half up without floating point drift. */
export function roundHalfUp(cents: number): number {
  return Math.floor(cents / 100) * 100 + (cents % 100 >= 50 ? 100 : 0);
}
