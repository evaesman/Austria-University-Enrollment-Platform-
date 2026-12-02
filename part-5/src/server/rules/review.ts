const DAY = 86_400_000;

/** A rule is due for review when lastCheckedAt + reviewIntervalDays < today. */
export function isDueForReview(r: { lastCheckedAt: Date; reviewIntervalDays: number; status?: string }, now = new Date()) {
  if (r.status && r.status === "ARCHIVED") return false;
  return r.lastCheckedAt.getTime() + r.reviewIntervalDays * DAY < now.getTime();
}
