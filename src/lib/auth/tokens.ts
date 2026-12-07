import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db";
import type { TokenType } from "@prisma/client";

export function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Create a single-use token and return the raw value (only ever sent by email). */
export async function issueToken(
  userId: string,
  type: TokenType,
  ttlMinutes: number,
): Promise<string> {
  // Invalidate earlier unused tokens of the same type.
  await prisma.token.updateMany({
    where: { userId, type, usedAt: null },
    data: { usedAt: new Date() },
  });
  const raw = randomToken();
  await prisma.token.create({
    data: {
      userId,
      type,
      tokenHash: hashToken(raw),
      expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
    },
  });
  return raw;
}

export async function consumeToken(
  raw: string,
  type: TokenType,
): Promise<{ userId: string } | null> {
  if (!raw || raw.length < 20) return null;
  const token = await prisma.token.findUnique({ where: { tokenHash: hashToken(raw) } });
  if (!token || token.type !== type || token.usedAt || token.expiresAt < new Date()) {
    return null;
  }
  const updated = await prisma.token.updateMany({
    where: { id: token.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (updated.count !== 1) return null;
  return { userId: token.userId };
}
