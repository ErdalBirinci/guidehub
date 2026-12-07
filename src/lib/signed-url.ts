import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

function sign(payload: string): string {
  return createHmac("sha256", env.fileUrlSecret).update(payload).digest("base64url");
}

/**
 * Short-lived signed URL for a private file. Used for administrator document
 * review: the link expires quickly and is bound to the file id.
 */
export function signedFileUrl(fileId: string, ttlSeconds = 300): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = sign(`${fileId}:${exp}`);
  return `/api/files/${fileId}?exp=${exp}&sig=${sig}`;
}

export function verifyFileSignature(fileId: string, exp: string | null, sig: string | null): boolean {
  if (!exp || !sig) return false;
  const expiry = Number(exp);
  if (!Number.isFinite(expiry) || expiry < Math.floor(Date.now() / 1000)) return false;
  const expected = sign(`${fileId}:${exp}`);
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
