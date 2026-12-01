/**
 * Case risk score (spec O1): days to the nearest open deadline minus the open blocking items.
 * Lower is riskier. A case without an upcoming deadline has no score (null) and sorts last.
 *
 * "Blocking" = open checklist items (TODO, IN_PROGRESS, BLOCKED) that are due on or before that
 * deadline, plus every item in BLOCKED status whatever its date (D-046).
 */
export type RiskInput = {
  deadlines: { dueAt: Date }[];
  items: { status: string; dueAt: Date | null }[];
};

const OPEN = new Set(["TODO", "IN_PROGRESS", "BLOCKED"]);
const DAY = 86_400_000;

export function nextDeadline<T extends { dueAt: Date }>(deadlines: T[], now: Date): T | null {
  return deadlines.filter((d) => d.dueAt.getTime() >= startOfDay(now)).sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())[0] ?? null;
}

export function blockingItems(items: RiskInput["items"], deadline: Date | null) {
  return items.filter((i) => OPEN.has(i.status) && (i.status === "BLOCKED" || (deadline && i.dueAt && i.dueAt.getTime() <= deadline.getTime()))).length;
}

export function riskScore({ deadlines, items }: RiskInput, now = new Date()): number | null {
  const next = nextDeadline(deadlines, now);
  if (!next) return null;
  const days = Math.floor((startOfDay(next.dueAt) - startOfDay(now)) / DAY);
  return days - blockingItems(items, next.dueAt);
}

/** Colour band for the queue: red under 14, amber under 30, green otherwise. */
export function riskBand(score: number | null): "red" | "amber" | "green" | "grey" {
  if (score === null) return "grey";
  if (score < 14) return "red";
  if (score < 30) return "amber";
  return "green";
}

function startOfDay(d: Date) {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}
