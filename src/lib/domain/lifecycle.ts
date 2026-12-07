import type { AssignmentStatus, OfferStatus, ListingStatus } from "@prisma/client";

export const OFFER_TRANSITIONS: Record<OfferStatus, OfferStatus[]> = {
  DRAFT: ["SENT", "WITHDRAWN"],
  SENT: ["VIEWED", "ACCEPTED", "REJECTED", "WITHDRAWN", "EXPIRED"],
  VIEWED: ["ACCEPTED", "REJECTED", "WITHDRAWN", "EXPIRED"],
  ACCEPTED: [],
  REJECTED: [],
  WITHDRAWN: [],
  EXPIRED: [],
};

export const ASSIGNMENT_TRANSITIONS: Record<AssignmentStatus, AssignmentStatus[]> = {
  DRAFT: ["OFFERED", "CANCELLED"],
  OFFERED: ["ACCEPTED", "DECLINED", "CANCELLED"],
  ACCEPTED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["IN_PROGRESS", "COMPLETED", "CANCELLED", "DISPUTED"],
  IN_PROGRESS: ["COMPLETED", "DISPUTED"],
  COMPLETED: [],
  DECLINED: [],
  CANCELLED: [],
  DISPUTED: ["COMPLETED", "CANCELLED", "CONFIRMED"],
};

export const LISTING_TRANSITIONS: Record<ListingStatus, ListingStatus[]> = {
  DRAFT: ["PENDING_APPROVAL", "PUBLISHED", "CLOSED"],
  PENDING_APPROVAL: ["PUBLISHED", "DRAFT", "CLOSED"],
  PUBLISHED: ["PAUSED", "CLOSED", "EXPIRED"],
  PAUSED: ["PUBLISHED", "CLOSED"],
  CLOSED: [],
  EXPIRED: [],
};

export function canTransition<T extends string>(
  map: Record<T, T[]>,
  from: T,
  to: T,
): boolean {
  return (map[from] ?? []).includes(to);
}

export function assertTransition<T extends string>(
  map: Record<T, T[]>,
  from: T,
  to: T,
): void {
  if (!canTransition(map, from, to)) {
    throw new Error(`Illegal transition ${from} → ${to}`);
  }
}

/** Assignment statuses that occupy the guide's calendar. */
export const BUSY_ASSIGNMENT_STATUSES: AssignmentStatus[] = [
  "ACCEPTED",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
];

export function isAssignmentBusy(status: AssignmentStatus): boolean {
  return BUSY_ASSIGNMENT_STATUSES.includes(status);
}

/** An offer is actionable only while sent/viewed and before expiry. */
export function offerIsActionable(
  status: OfferStatus,
  expiresAt: Date,
  now: Date = new Date(),
): boolean {
  return (status === "SENT" || status === "VIEWED") && expiresAt.getTime() > now.getTime();
}

export function offerIsExpired(status: OfferStatus, expiresAt: Date, now: Date = new Date()): boolean {
  return (status === "SENT" || status === "VIEWED") && expiresAt.getTime() <= now.getTime();
}
