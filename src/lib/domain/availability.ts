import { startOfUtcDay, weekdayUtc } from "@/lib/dates";

export type AvailabilityRuleInput = {
  weekday: number;
  type: "AVAILABLE" | "UNAVAILABLE";
};

export type AvailabilityBlockInput = {
  startDate: Date;
  endDate: Date;
  type: "AVAILABLE" | "UNAVAILABLE";
};

export type BusyRange = { startDate: Date; endDate: Date };

export type AvailabilityVerdict = {
  available: boolean;
  reason: "FREE" | "BLOCKED" | "ASSIGNMENT" | "UNKNOWN";
};

/**
 * Resolve availability for an inclusive date range.
 * Precedence: confirmed assignment > explicit date block > weekly rule > unknown.
 * Unknown is never treated as available.
 */
export function resolveAvailability(params: {
  start: Date;
  end: Date;
  blocks: AvailabilityBlockInput[];
  rules: AvailabilityRuleInput[];
  assignments: BusyRange[];
}): AvailabilityVerdict {
  const start = startOfUtcDay(params.start);
  const end = startOfUtcDay(params.end);
  if (end < start) return { available: false, reason: "UNKNOWN" };

  const assignmentConflict = params.assignments.some(
    (a) => a.startDate <= end && start <= a.endDate,
  );
  if (assignmentConflict) return { available: false, reason: "ASSIGNMENT" };

  const overlapping = params.blocks.filter((b) => b.startDate <= end && start <= b.endDate);
  if (overlapping.some((b) => b.type === "UNAVAILABLE")) {
    return { available: false, reason: "BLOCKED" };
  }
  if (overlapping.some((b) => b.type === "AVAILABLE")) {
    return { available: true, reason: "FREE" };
  }

  // Walk each day against weekly rules; every day must be marked available.
  let cursor = start;
  let anyRule = false;
  for (let i = 0; i < 400 && cursor <= end; i++) {
    const rule = params.rules.find((r) => r.weekday === weekdayUtc(cursor));
    if (rule) {
      anyRule = true;
      if (rule.type === "UNAVAILABLE") return { available: false, reason: "BLOCKED" };
    }
    cursor = new Date(cursor.getTime() + 86_400_000);
  }
  if (anyRule) return { available: true, reason: "FREE" };
  return { available: false, reason: "UNKNOWN" };
}

type CalendarCellStatus =
  | "ASSIGNMENT"
  | "UNAVAILABLE"
  | "AVAILABLE"
  | "RULE_UNAVAILABLE"
  | "RULE_AVAILABLE"
  | "UNKNOWN";

type CalendarCell = { date: Date | null; status: CalendarCellStatus };

/**
 * Month grid for the availability calendar. Assignment dates take precedence
 * over explicit blocks and weekly rules, matching resolveAvailability.
 */
export function buildMonthCalendar(params: {
  monthStart: Date;
  assignments: BusyRange[];
  blocks: AvailabilityBlockInput[];
  rules: AvailabilityRuleInput[];
}): CalendarCell[] {
  const year = params.monthStart.getUTCFullYear();
  const month = params.monthStart.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const leadingBlanks = (params.monthStart.getUTCDay() + 6) % 7;
  const rules = new Map(params.rules.map((rule) => [rule.weekday, rule.type]));
  const cells: CalendarCell[] = [];

  for (let blank = 0; blank < leadingBlanks; blank++) {
    cells.push({ date: null, status: "UNKNOWN" });
  }
  for (let day = 0; day < daysInMonth; day++) {
    const date = new Date(Date.UTC(year, month, day + 1));
    const assignment = params.assignments.find((item) => item.startDate <= date && date <= item.endDate);
    const blocks = params.blocks.filter((block) => block.startDate <= date && date <= block.endDate);
    let status: CalendarCellStatus = "UNKNOWN";
    if (assignment) status = "ASSIGNMENT";
    else if (blocks.some((block) => block.type === "UNAVAILABLE")) status = "UNAVAILABLE";
    else if (blocks.some((block) => block.type === "AVAILABLE")) status = "AVAILABLE";
    else {
      const rule = rules.get(date.getUTCDay());
      if (rule === "UNAVAILABLE") status = "RULE_UNAVAILABLE";
      else if (rule === "AVAILABLE") status = "RULE_AVAILABLE";
    }
    cells.push({ date, status });
  }
  return cells;
}

/** Conflicting confirmed assignments for a guide. */
export function findConflicts(assignments: BusyRange[], start: Date, end: Date): BusyRange[] {
  return assignments.filter((a) => a.startDate <= end && start <= a.endDate);
}
