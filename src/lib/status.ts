import type { Dict } from "@/lib/i18n";

type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "orange" | "petrol";

const MAP: Record<string, { key: keyof Dict; tone: Tone }> = {
  DRAFT: { key: "status.draft", tone: "neutral" },
  PENDING_APPROVAL: { key: "status.pendingApproval", tone: "warning" },
  PUBLISHED: { key: "status.published", tone: "success" },
  PAUSED: { key: "status.paused", tone: "warning" },
  CLOSED: { key: "status.closed", tone: "neutral" },
  EXPIRED: { key: "status.expired", tone: "neutral" },
  OPEN: { key: "status.open", tone: "info" },
  ACTIVE: { key: "status.active", tone: "success" },
  SUSPENDED: { key: "status.suspended", tone: "danger" },
  CANCELED: { key: "status.canceled", tone: "neutral" },
  CANCELLED: { key: "status.cancelled", tone: "neutral" },
  TRIALING: { key: "status.trialing", tone: "info" },
  PAST_DUE: { key: "status.pastDue", tone: "warning" },
  COMPLETED: { key: "status.completed", tone: "petrol" },
  CONFIRMED: { key: "status.confirmed", tone: "success" },
  IN_PROGRESS: { key: "status.inProgress", tone: "info" },
  OFFERED: { key: "status.offered", tone: "info" },
  ACCEPTED: { key: "status.accepted", tone: "success" },
  DECLINED: { key: "status.declined", tone: "danger" },
  WITHDRAWN: { key: "status.withdrawn", tone: "neutral" },
  DISPUTED: { key: "status.disputed", tone: "danger" },
  SENT: { key: "status.sent", tone: "info" },
  VIEWED: { key: "status.viewed", tone: "info" },
  SHORTLISTED: { key: "status.shortlisted", tone: "petrol" },
  SUBMITTED: { key: "status.submitted", tone: "info" },
  REVIEWING: { key: "status.reviewing", tone: "info" },
  RESOLVED: { key: "status.resolved", tone: "success" },
  DISMISSED: { key: "status.dismissed", tone: "neutral" },
  FLAGGED: { key: "status.flagged", tone: "warning" },
  HIDDEN: { key: "status.hidden", tone: "danger" },
  NOT_SUBMITTED: { key: "label.notSubmitted", tone: "neutral" },
  PENDING: { key: "label.pending", tone: "warning" },
  APPROVED: { key: "label.approved", tone: "success" },
  REJECTED: { key: "label.rejected", tone: "danger" },
  ADDITIONAL_INFO_REQUIRED: { key: "label.additionalInfoRequired", tone: "warning" },
  UNVERIFIED: { key: "label.unverified", tone: "neutral" },
  VERIFIED: { key: "label.verified", tone: "success" },
  PAID: { key: "status.paid", tone: "success" },
  PENDING_PAYMENT: { key: "label.pending", tone: "warning" },
  FAILED: { key: "label.rejected", tone: "danger" },
  WAIVED: { key: "status.dismissed", tone: "neutral" },
  INVOICED: { key: "status.invoiced", tone: "info" },
  REFUNDED: { key: "status.refunded", tone: "neutral" },
  UNCOLLECTIBLE: { key: "status.pastDue", tone: "warning" },
  VOID: { key: "status.dismissed", tone: "neutral" },
};

export function statusLabel(
  t: (key: keyof Dict) => string,
  status: string | null | undefined,
): { label: string; tone: Tone } {
  if (!status) return { label: "—", tone: "neutral" };
  const entry = MAP[status];
  if (!entry) return { label: status.replaceAll("_", " ").toLowerCase(), tone: "neutral" };
  return { label: t(entry.key), tone: entry.tone };
}

export const GUIDE_TYPE_KEYS: Record<string, keyof Dict> = {
  LICENSED_GUIDE: "search.guideType.licensed",
  TOUR_LEADER: "search.guideType.tourLeader",
  LOCAL_GUIDE: "search.guideType.local",
  DRIVER_GUIDE: "search.guideType.driver",
  LOCAL_EXPERT: "search.guideType.expert",
};

export const AGENCY_TYPE_KEYS: Record<string, keyof Dict> = {
  TOUR_OPERATOR: "agency.company.types.tourOperator",
  INCOMING_DMC: "agency.company.types.incomingDmc",
  GROUP_TRAVEL: "agency.company.types.groupTravel",
  MICE: "agency.company.types.mice",
  CRUISE_EXCURSION: "agency.company.types.cruise",
  CORPORATE: "agency.company.types.corporate",
  OTHER: "agency.company.types.other",
};

export const PROFICIENCY_LABELS: Record<string, { en: string; tr: string }> = {
  NATIVE: { en: "Native", tr: "Ana dil" },
  FLUENT: { en: "Fluent", tr: "Akıcı" },
  PROFESSIONAL: { en: "Professional", tr: "Profesyonel" },
  INTERMEDIATE: { en: "Intermediate", tr: "Orta" },
  BASIC: { en: "Basic", tr: "Temel" },
};
