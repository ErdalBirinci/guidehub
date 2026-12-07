import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import type { AgencyMemberRole, Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { hashToken } from "./tokens";

export const SESSION_COOKIE = "gh_session";
const SESSION_TTL_DAYS = 30;

export type SessionUser = {
  id: string;
  email: string;
  role: Role;
  firstName: string;
  lastName: string;
  fullName: string;
  locale: string;
  status: "ACTIVE" | "SUSPENDED" | "DELETED";
  emailVerifiedAt: Date | null;
  guideProfileId: string | null;
  agencies: { id: string; name: string; slug: string; role: AgencyMemberRole }[];
};

export async function createSession(userId: string, meta?: { ip?: string; userAgent?: string }) {
  const raw = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86_400_000);
  await prisma.session.create({
    data: {
      tokenHash: hashToken(raw),
      userId,
      expiresAt,
      ipAddress: meta?.ip ?? null,
      userAgent: meta?.userAgent?.slice(0, 300) ?? null,
    },
  });
  const store = await cookies();
  store.set(SESSION_COOKIE, raw, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  return { expiresAt };
}

export async function destroySession() {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (raw) {
    await prisma.session.deleteMany({ where: { tokenHash: hashToken(raw) } });
  }
  store.delete(SESSION_COOKIE);
}

export async function destroyAllSessions(userId: string) {
  await prisma.session.deleteMany({ where: { userId } });
}

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(raw) },
    include: {
      user: {
        include: {
          guideProfile: { select: { id: true } },
          agencyMemberships: {
            include: { agency: { select: { id: true, name: true, slug: true, deletedAt: true } } },
          },
        },
      },
    },
  });
  if (!session || session.expiresAt < new Date()) return null;
  const user = session.user;
  if (user.status !== "ACTIVE" || user.deletedAt) return null;

  return {
    id: user.id,
    email: user.email,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: `${user.firstName} ${user.lastName}`.trim(),
    locale: user.locale,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    guideProfileId: user.guideProfile?.id ?? null,
    agencies: user.agencyMemberships
      .filter((m) => !m.agency.deletedAt)
      .map((m) => ({ id: m.agency.id, name: m.agency.name, slug: m.agency.slug, role: m.role })),
  };
});

/** Session metadata renewal used by the login action only (cookies cannot be set in RSC). */
export async function touchSession() {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (!raw) return;
  await prisma.session.updateMany({
    where: { tokenHash: hashToken(raw) },
    data: { lastSeenAt: new Date() },
  });
}
