import { db } from "@/lib/db";
import { applyRulesToCase, serializeDiff, type CaseWithContext } from "@/server/rules/service";
import { getStudentCase } from "@/server/cases/student-case";

export const MAX_SHORTLIST = 20;

type Target = { programId?: string; partnerId?: string };

/** Add a program (Track A) or an Erasmus partner (Track B) to the student's shortlist. Idempotent. */
export async function addToShortlist(userId: string, t: Target) {
  if (!!t.programId === !!t.partnerId) throw new Error("One target");
  const count = await db.shortlist.count({ where: { userId, deletedAt: null } });
  const where = t.programId ? { userId_programId: { userId, programId: t.programId } } : { userId_erasmusPartnerId: { userId, erasmusPartnerId: t.partnerId! } };
  const existing = await db.shortlist.findUnique({ where });
  if (existing && !existing.deletedAt) return existing;
  if (count >= MAX_SHORTLIST) throw new Error("full");
  if (t.programId && !(await db.program.findUnique({ where: { id: t.programId } }))) throw new Error("notFound");
  if (t.partnerId && !(await db.erasmusPartner.findUnique({ where: { id: t.partnerId } }))) throw new Error("notFound");
  if (existing) return db.shortlist.update({ where: { id: existing.id }, data: { deletedAt: null } });
  return db.shortlist.create({ data: { userId, programId: t.programId ?? null, erasmusPartnerId: t.partnerId ?? null } });
}

export async function removeFromShortlist(userId: string, id: string) {
  await db.shortlist.updateMany({ where: { id, userId }, data: { deletedAt: new Date() } });
}

export function listShortlist(userId: string) {
  return db.shortlist.findMany({
    where: { userId, deletedAt: null },
    orderBy: { createdAt: "asc" },
    include: { program: { include: { university: true } }, erasmusPartner: true },
  });
}

/** Load the entry and check it fits the student's track. */
async function targetFor(userId: string, shortlistId: string) {
  const c = await getStudentCase(userId);
  if (!c) throw new Error("No case");
  const s = await db.shortlist.findFirst({ where: { id: shortlistId, userId, deletedAt: null }, include: { program: { include: { university: true } }, erasmusPartner: true } });
  if (!s) throw new Error("notFound");
  if (c.track === "A" && !s.program) throw new Error("wrongTrack");
  if (c.track === "B" && !s.erasmusPartner) throw new Error("wrongTrack");
  const mutate = (b: CaseWithContext): CaseWithContext =>
    c.track === "A"
      ? { ...b, targetProgramId: s.program!.id, targetProgram: s.program! }
      : { ...b, targetErasmusPartnerId: s.erasmusPartner!.id, targetErasmusPartner: s.erasmusPartner! };
  return { c, s, mutate };
}

/** What happens to the checklist when this entry becomes the target. Nothing is written. */
export async function previewTarget(userId: string, shortlistId: string, locale: string) {
  const { c, mutate } = await targetFor(userId, shortlistId);
  const { diff, summary } = await applyRulesToCase(c.id, { dryRun: true, mutate });
  return { diff: serializeDiff(diff, locale), summary };
}

/** Set the case's target program / Erasmus partner and re-run the rules. */
export async function setTarget(userId: string, shortlistId: string) {
  const { c, s } = await targetFor(userId, shortlistId);
  await db.case.update({
    where: { id: c.id },
    data: c.track === "A" ? { targetProgramId: s.program!.id } : { targetErasmusPartnerId: s.erasmusPartner!.id },
  });
  await db.caseEvent.create({ data: { caseId: c.id, actorId: userId, kind: "TARGET_CHANGED", payload: { programId: s.programId, partnerId: s.erasmusPartnerId } } });
  return applyRulesToCase(c.id, { actorId: userId, reason: "target" });
}
