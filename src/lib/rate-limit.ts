/**
 * Lightweight in-process rate limiting for login, registration, password reset
 * and messaging. In a multi-instance deployment this is complemented by the
 * per-account lockout fields stored in the database.
 */
const buckets = new Map<string, number[]>();

let lastSweep = Date.now();

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, timestamps] of buckets) {
    const fresh = timestamps.filter((ts) => now - ts < 3_600_000);
    if (fresh.length === 0) buckets.delete(key);
    else buckets.set(key, fresh);
  }
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  sweep(now);
  const timestamps = (buckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= limit) {
    const oldest = timestamps[0];
    buckets.set(key, timestamps);
    return {
      ok: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)),
    };
  }
  timestamps.push(now);
  buckets.set(key, timestamps);
  return { ok: true, remaining: limit - timestamps.length, retryAfterSeconds: 0 };
}

export function resetRateLimit(key: string) {
  buckets.delete(key);
}
