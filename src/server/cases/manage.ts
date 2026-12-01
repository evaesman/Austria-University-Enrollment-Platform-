import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { assertCan, can, type Actor } from "@/lib/permissions";
import { notify } from "@/server/notifications/notify";
import { loadConversation, handBack } from "@/server/chat/service";
import { parseQueueFilter, type QueueFilter } from "./office-cases";

// ───────────────────────────── Assignment ─────────────────────────────

/** Bulk assign (senior agents and admins). `agentId: null` unassigns. */
export async function assignCases(user: Actor, caseIds: string[], agentId: string | null) {
  assertCan(user, "case:assign");
  if (agentId) {
    const agent = await db.user.findFirst({ where: { id: agentId, role: { in: ["AGENT", "SENIOR_AGENT"] }, deletedAt: null } });
    if (!agent) throw new Error("Not an agent");
  }
  const cases = await db.case.findMany({ where: { id: { in: caseIds }, deletedAt: null }, select: { id: true, assignedAgentId: true } });
  const changed = cases.filter((c) => c.assignedAgentId !== agentId);
  for (const c of changed) {
    await db.case.update({ where: { id: c.id }, data: { assignedAgentId: agentId } });
    await db.caseEvent.create({ data: { caseId: c.id, actorId: user.id, kind: "ASSIGNED", payload: { from: c.assignedAgentId, to: agentId } } });
    await audit(user, "case.assign", "Case", c.id, { from: c.assignedAgentId, to: agentId });
  }
  if (agentId && changed.length && agentId !== user.id) {
    await notify(agentId, "CASE_ASSIGNED", { key: "casesAssigned", params: { count: changed.length } }, "/office/cases?agent=me");
  }
  return changed.length;
}

// ───────────────────────────── Exceptions ─────────────────────────────

export async function markException(user: Actor, caseId: string, reason: string) {
  const c = await db.case.findFirst({ where: { id: caseId, deletedAt: null } });
  if (!c) throw new Error("Case not found");
  assertCan(user, "case:exception", c);
  const text = reason.trim();
  if (!text) throw new Error("Reason required");
  await db.case.update({ where: { id: caseId }, data: { isException: true, exceptionReason: text, exceptionAt: new Date() } });
  await db.caseEvent.create({ data: { caseId, actorId: user.id, kind: "EXCEPTION", payload: { reason: text } } });
  await audit(user, "case.exception", "Case", caseId, { reason: text });
  // Seniors own the exception queue: tell them, unless the one marking it is a senior.
  if (user.role === "AGENT") {
    const seniors = await db.user.findMany({ where: { role: "SENIOR_AGENT", deletedAt: null }, select: { id: true } });
    for (const s of seniors) await notify(s.id, "CASE_EXCEPTION", { key: "caseException" }, `/office/exceptions`);
  }
}

/**
 * Close an exception. `resolve` ends it with a note. `returnToFlow` also hands an escalated
 * chat back to the AI, so an AI-run case continues as before.
 */
export async function closeException(user: Actor, caseId: string, opts: { note: string; returnToFlow: boolean }) {
  assertCan(user, "exceptions:read");
  const c = await db.case.findFirst({ where: { id: caseId, deletedAt: null }, include: { conversation: true } });
  if (!c) throw new Error("Case not found");
  const note = opts.note.trim();
  if (!note) throw new Error("Note required");
  await db.case.update({ where: { id: caseId }, data: { isException: false, exceptionReason: null, exceptionAt: null } });
  if (opts.returnToFlow && c.conversation?.escalated) {
    const conv = await loadConversation(c.conversation.id);
    if (conv) await handBack(user, conv);
  }
  await db.caseEvent.create({
    data: { caseId, actorId: user.id, kind: "EXCEPTION_CLOSED", payload: { note, returnToFlow: opts.returnToFlow, reason: c.exceptionReason } },
  });
  await audit(user, opts.returnToFlow ? "case.exception.returnToFlow" : "case.exception.resolve", "Case", caseId, { note });
}

/** O4: exception cases plus chat escalations (by the AI or the student) still waiting for a person. */
export async function listExceptions(user: Actor) {
  assertCan(user, "exceptions:read");
  const rows = await db.case.findMany({
    where: { deletedAt: null, OR: [{ isException: true }, { conversation: { escalated: true } }] },
    include: {
      student: { select: { name: true, email: true } },
      assignedAgent: { select: { id: true, name: true } },
      conversation: { select: { id: true, escalated: true, escalatedAt: true } },
    },
  });
  const escalations = await db.aiStepLog.findMany({
    where: { caseId: { in: rows.map((r) => r.id) }, step: "CHAT_REPLY", outcome: "ESCALATED" },
    orderBy: { createdAt: "desc" },
    select: { caseId: true, meta: true, createdAt: true },
  });
  return rows
    .map((c) => {
      const since = c.isException ? c.exceptionAt ?? c.updatedAt : c.conversation?.escalatedAt ?? c.updatedAt;
      // The AI log written for the message that caused this escalation (same minute).
      const at = c.conversation?.escalatedAt?.getTime();
      const ai = at ? escalations.find((e) => e.caseId === c.id && Math.abs(e.createdAt.getTime() - at) < 60_000) : undefined;
      const meta = (ai?.meta ?? {}) as { escalation?: string; topic?: string; error?: string };
      return {
        id: c.id,
        student: c.student,
        track: c.track,
        stage: c.stage,
        handlerMode: c.handlerMode,
        owner: c.assignedAgent,
        kind: c.isException ? ("EXCEPTION" as const) : ("ESCALATION" as const),
        escalated: !!c.conversation?.escalated,
        conversationId: c.conversation?.id ?? null,
        reason: c.isException ? c.exceptionReason ?? "" : null,
        /** Why the chat went to a person: a guardrail topic, an AI reason, or the student asking. */
        escalationReason: c.conversation?.escalated ? (meta.topic ?? meta.escalation ?? meta.error ?? (ai ? "ai" : "student_request")).replace(/^ai_unavailable:.*/, "ai_unavailable") : null,
        since,
      };
    })
    .sort((a, b) => a.since.getTime() - b.since.getTime());
}

// ───────────────────────────── Saved views ─────────────────────────────

export async function listSavedViews(userId: string) {
  const rows = await db.savedView.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  return rows.map((v) => ({ id: v.id, name: v.name, query: parseQueueFilter((v.query ?? {}) as Record<string, unknown>) }));
}

export async function saveView(user: Actor, name: string, query: QueueFilter) {
  const clean = parseQueueFilter(query as Record<string, unknown>);
  if (!can(user, "cases:all")) delete clean.agent;
  const count = await db.savedView.count({ where: { userId: user.id } });
  if (count >= 20) throw new Error("Too many views");
  return db.savedView.create({ data: { userId: user.id, name: name.trim().slice(0, 40), query: clean as Prisma.InputJsonValue } });
}

export async function deleteView(user: Actor, id: string) {
  await db.savedView.deleteMany({ where: { id, userId: user.id } });
}
