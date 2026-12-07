/**
 * Commission calculation. All arithmetic is integer cents and basis points.
 * A ledger entry snapshots the rate so later plan changes never rewrite history.
 */

export type CommissionInput = {
  grossAmountCents: number;
  rateBp: number;
  baseAmountCents?: number;
};

export type CommissionResult = {
  grossAmountCents: number;
  baseAmountCents: number;
  rateBp: number;
  commissionCents: number;
};

export function computeCommission({ grossAmountCents, rateBp, baseAmountCents }: CommissionInput): CommissionResult {
  const base = baseAmountCents ?? grossAmountCents;
  if (grossAmountCents < 0 || base < 0 || rateBp < 0) {
    throw new Error("Negative amounts are not allowed");
  }
  if (rateBp > 10_000) {
    throw new Error("Commission rate cannot exceed 100%");
  }
  // Integer half-up rounding: (base * rateBp) / 10000
  const commissionCents = Math.floor((base * rateBp + 5_000) / 10_000);
  return { grossAmountCents, baseAmountCents: base, rateBp, commissionCents };
}

export function formatBasisPoints(rateBp: number): string {
  const percent = rateBp / 100;
  return `${Number.isInteger(percent) ? percent : percent.toFixed(2)}%`;
}
