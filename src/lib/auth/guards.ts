import "server-only";
import { redirect } from "next/navigation";
import type { AgencyMemberRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser, type SessionUser } from "./session";

export class AuthorizationError extends Error {
  status: number;
  constructor(message = "forbidden", status = 403) {
    super(message);
    this.status = status;
  }
}

export async function requireAuth(locale: string, opts?: { verified?: boolean }): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login`);
  if (opts?.verified === true && !user.emailVerifiedAt) {
    redirect(`/${locale}/verify-email?pending=1`);
  }
  return user;
}

export async function requireAdmin(locale: string): Promise<SessionUser> {
  const user = await requireAuth(locale);
  if (user.role !== "ADMIN") redirect(`/${locale}/dashboard`);
  return user;
}

/** Guide context: the session user plus their guide profile id. */
export async function requireGuide(locale: string): Promise<SessionUser & { guideProfileId: string }> {
  const user = await requireAuth(locale);
  if (user.role !== "GUIDE" || !user.guideProfileId) redirect(`/${locale}/dashboard`);
  return user as SessionUser & { guideProfileId: string };
}

export type AgencyContext = {
  user: SessionUser;
  agencyId: string;
  agencyName: string;
  role: AgencyMemberRole;
};

const ROLE_RANK: Record<AgencyMemberRole, number> = {
  OWNER: 5,
  ADMIN: 4,
  OPERATIONS: 3,
  BOOKING: 2,
  STAFF: 1,
};

export function hasAgencyRole(role: AgencyMemberRole, minimum: AgencyMemberRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

export async function getAgencyMembership(userId: string, membershipId?: string) {
  const membership = await prisma.agencyMember.findFirst({
    where: {
      userId,
      ...(membershipId ? { agencyId: membershipId } : {}),
      agency: { deletedAt: null },
    },
    include: { agency: true },
    orderBy: { createdAt: "asc" },
  });
  return membership;
}

export async function requireAgency(
  locale: string,
  minimumRole: AgencyMemberRole = "STAFF",
): Promise<AgencyContext> {
  const user = await requireAuth(locale);
  if (user.role !== "AGENCY" && user.role !== "ADMIN") redirect(`/${locale}/dashboard`);
  const membership = await getAgencyMembership(user.id);
  if (!membership) redirect(`/${locale}/dashboard`);
  if (!hasAgencyRole(membership.role, minimumRole)) {
    throw new AuthorizationError("Insufficient agency role");
  }
  return {
    user,
    agencyId: membership.agencyId,
    agencyName: membership.agency.name,
    role: membership.role,
  };
}

/** Verify a user may act for an agency (server-side, never trusts form input alone). */
export async function assertAgencyAccess(
  userId: string,
  agencyId: string,
  minimumRole: AgencyMemberRole = "STAFF",
) {
  const membership = await prisma.agencyMember.findUnique({
    where: { agencyId_userId: { agencyId, userId } },
  });
  if (!membership || !hasAgencyRole(membership.role, minimumRole)) {
    throw new AuthorizationError("Not a member of this agency with sufficient role");
  }
  return membership;
}

export async function assertGuideOwnsOffer(guideProfileId: string, offerId: string) {
  const offer = await prisma.offer.findUnique({ where: { id: offerId } });
  if (!offer || offer.guideProfileId !== guideProfileId) throw new AuthorizationError("not_found", 404);
  return offer;
}
