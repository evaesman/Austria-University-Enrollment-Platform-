import type { CaseStage } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import type { Actor } from "@/lib/permissions";
import { isValidStage, stageIndex } from "@/lib/stages";
import { trackEvent } from "@/server/analytics/track";
import { onStageChanged } from "@/server/payments/service";

/**
 * Move a case to another stage of its track. `forwardOnly` ignores moves backwards (used when a
 * student reports a submission, so a late report never undoes progress).
 */
export async function moveStage(caseId: string, to: CaseStage, actor: Actor | null, opts: { forwardOnly?: boolean; reason?: string } = {}) {
  const c = await db.case.findUniqueOrThrow({ where: { id: caseId }, select: { stage: true, track: true } });
  if (!isValidStage(c.track, to) || c.stage === to) return false;
  if (opts.forwardOnly && stageIndex(c.track, to) <= stageIndex(c.track, c.stage)) return false;
  await db.$transaction([
    db.case.update({ where: { id: caseId }, data: { stage: to, stageChangedAt: new Date(), ...(to === "CLOSED" ? { closedAt: new Date() } : {}) } }),
    db.caseEvent.create({ data: { caseId, actorId: actor?.id ?? null, kind: "STAGE_CHANGED", payload: { from: c.stage, to, reason: opts.reason ?? null } } }),
  ]);
  await trackEvent("case_stage_changed", { userId: actor?.id, caseId, track: c.track, props: { from: c.stage, to } });
  await audit(actor, "case.stage", "Case", caseId, { from: c.stage, to });
  // Part 2 of the package fee becomes due at ADMITTED (Track A) / NOMINATED (Track B).
  await onStageChanged(caseId, to).catch((e) => console.error("[payments] part 2 trigger failed", e));
  return true;
}
