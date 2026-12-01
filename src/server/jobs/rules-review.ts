import { db } from "@/lib/db";
import { notify } from "@/server/notifications/notify";
import { isDueForReview } from "@/server/rules/review";

/** Published rules whose last check is older than their review interval. */
export async function rulesDueForReview(now = new Date()) {
  const rules = await db.rule.findMany({ where: { status: "PUBLISHED" }, select: { id: true, key: true, ownerId: true, lastCheckedAt: true, reviewIntervalDays: true } });
  return rules.filter((r) => isDueForReview(r, now));
}

/** Daily: tells each rules owner how many of their rules are due (rules without an owner go to every rules owner). */
export async function notifyRulesReview(now = new Date()) {
  const due = await rulesDueForReview(now);
  if (!due.length) return { due: 0, notified: 0 };
  const owners = await db.user.findMany({ where: { role: { in: ["RULES_OWNER", "ADMIN"] }, deletedAt: null }, select: { id: true, role: true } });
  const fallback = owners.filter((o) => o.role === "RULES_OWNER").map((o) => o.id);
  const counts = new Map<string, number>();
  for (const r of due) {
    const targets = r.ownerId && owners.some((o) => o.id === r.ownerId) ? [r.ownerId] : fallback.length ? fallback : owners.map((o) => o.id);
    for (const id of targets) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  for (const [userId, count] of counts) {
    await notify(userId, "rulesDueReview", { key: "rulesDueReview", params: { count } }, "/office/rules?review=due", { payload: { ruleIds: due.map((r) => r.id) } });
  }
  return { due: due.length, notified: counts.size };
}
