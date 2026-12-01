import type { HandlerMode, Message, Prisma, ReferralTarget, SenderType } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { assertCan, can, type Actor } from "@/lib/permissions";
import { getConfigNumber, isFeatureEnabled } from "@/server/config/values";
import { trackEvent } from "@/server/analytics/track";
import { notify } from "@/server/notifications/notify";
import { getRealtime, topics } from "@/providers/realtime";
import { REFERRAL_LINKS, resolveMode } from "./guardrails";

export const STUDENT_ONLINE_MS = 5 * 60_000; // spec 11: email only if not online for 5 minutes
export const STAFF_ONLINE_MS = 5 * 60_000;

/** System messages are stored with a translation key so each reader sees them in their own language. */
export type SystemMeta = {
  system: { key: string; params?: Record<string, string | number> };
  referrals?: { target: ReferralTarget; url: string }[];
};

export const convInclude = {
  case: { select: { id: true, studentId: true, assignedAgentId: true, handlerMode: true, track: true, deletedAt: true } },
} satisfies Prisma.ConversationInclude;
export type ConvWithCase = Prisma.ConversationGetPayload<{ include: typeof convInclude }>;

export function convResource(conv: ConvWithCase) {
  return { studentId: conv.case.studentId, assignedAgentId: conv.case.assignedAgentId };
}

export async function loadConversation(id: string): Promise<ConvWithCase | null> {
  const conv = await db.conversation.findUnique({ where: { id }, include: convInclude });
  return conv && !conv.case.deletedAt ? conv : null;
}

export async function conversationForCase(caseId: string): Promise<ConvWithCase> {
  const existing = await db.conversation.findUnique({ where: { caseId }, include: convInclude });
  if (existing) return existing;
  return db.conversation.create({ data: { caseId }, include: convInclude });
}

export async function effectiveMode(conv: ConvWithCase): Promise<HandlerMode> {
  return resolveMode(conv.case.handlerMode, await isFeatureEnabled("chat.ai_autoreply"));
}

export async function slaHours() {
  return getConfigNumber("chat.slaHours", 24);
}

// ───────────────────────────── Publishing ─────────────────────────────

/** Who should hear about inbox changes: the assigned agent and everyone who sees all cases. */
async function publishInbox(conv: ConvWithCase) {
  const rt = getRealtime();
  const ev = { type: "inbox" as const, conversationId: conv.id };
  await rt.publish(topics.staff, ev);
  if (conv.case.assignedAgentId) {
    await rt.publish(topics.user(conv.case.assignedAgentId), ev);
    await rt.publish(topics.user(conv.case.assignedAgentId), { type: "badges" });
  }
}

export async function publishConversation(conv: ConvWithCase) {
  await getRealtime().publish(topics.conversation(conv.id), { type: "conversation", conversationId: conv.id });
  await publishInbox(conv);
}

// ───────────────────────────── Messages ─────────────────────────────

export async function postMessage(args: {
  conv: ConvWithCase;
  senderType: SenderType;
  senderId?: string | null;
  body: string;
  attachments?: string[];
  isInternal?: boolean;
  aiMeta?: Prisma.InputJsonValue;
}): Promise<Message> {
  const { conv, senderType } = args;
  const internal = !!args.isInternal;
  const now = new Date();
  const convData: Prisma.ConversationUpdateInput = {};
  if (!internal) {
    convData.lastMessageAt = now;
    if (senderType === "STUDENT") {
      convData.unreadForAgent = { increment: 1 };
      if (!conv.waitingSince) convData.waitingSince = now;
    } else {
      convData.unreadForStudent = { increment: 1 };
      if (senderType === "AGENT" || senderType === "AI") convData.waitingSince = null;
    }
  }
  const [msg] = await db.$transaction([
    db.message.create({
      data: {
        conversationId: conv.id,
        senderType,
        senderId: args.senderId ?? null,
        body: args.body,
        attachments: args.attachments ?? [],
        isInternal: internal,
        aiMeta: args.aiMeta,
      },
    }),
    db.conversation.update({ where: { id: conv.id }, data: convData }),
  ]);
  const rt = getRealtime();
  await rt.publish(topics.conversation(conv.id), { type: "message", conversationId: conv.id, messageId: msg.id, internal });
  if (!internal) await rt.publish(topics.user(conv.case.studentId), { type: "badges" });
  await publishInbox(conv);
  return msg;
}

/** Attachments must be versions of documents in this case. */
export async function validAttachments(caseId: string, versionIds: string[]) {
  if (!versionIds.length) return [];
  const rows = await db.documentVersion.findMany({
    where: { id: { in: versionIds }, document: { caseId, deletedAt: null } },
    select: { id: true },
  });
  const ok = new Set(rows.map((r) => r.id));
  return versionIds.filter((id) => ok.has(id));
}

export async function postSystemMessage(conv: ConvWithCase, meta: SystemMeta, fallbackText: string, opts: { internal?: boolean } = {}) {
  return postMessage({ conv, senderType: "SYSTEM", body: fallbackText, isInternal: opts.internal, aiMeta: meta as unknown as Prisma.InputJsonValue });
}

// ───────────────────────────── Read state ─────────────────────────────

export async function markRead(user: Actor, conv: ConvWithCase) {
  assertCan(user, "chat:read", convResource(conv));
  const now = new Date();
  if (user.role === "STUDENT") {
    const res = await db.message.updateMany({
      where: { conversationId: conv.id, senderType: { not: "STUDENT" }, isInternal: false, readAt: null },
      data: { readAt: now },
    });
    if (res.count === 0 && conv.unreadForStudent === 0) return;
    await db.conversation.update({ where: { id: conv.id }, data: { unreadForStudent: 0 } });
    await getRealtime().publish(topics.conversation(conv.id), { type: "read", conversationId: conv.id, by: "STUDENT" });
    await getRealtime().publish(topics.user(user.id), { type: "badges" });
  } else {
    const res = await db.message.updateMany({
      where: { conversationId: conv.id, senderType: "STUDENT", readAt: null },
      data: { readAt: now },
    });
    if (res.count === 0 && conv.unreadForAgent === 0) return;
    await db.conversation.update({ where: { id: conv.id }, data: { unreadForAgent: 0 } });
    await getRealtime().publish(topics.conversation(conv.id), { type: "read", conversationId: conv.id, by: "STAFF" });
    await getRealtime().publish(topics.user(user.id), { type: "badges" });
    await publishInbox(conv);
  }
}

// ───────────────────────────── Escalation ─────────────────────────────

/** People to tell about a conversation: the assigned agent, or the senior agents when nobody is assigned. */
export async function caseHandlers(conv: ConvWithCase): Promise<string[]> {
  if (conv.case.assignedAgentId) return [conv.case.assignedAgentId];
  const seniors = await db.user.findMany({ where: { role: "SENIOR_AGENT", deletedAt: null }, select: { id: true } });
  return seniors.map((s) => s.id);
}

export async function escalate(
  conv: ConvWithCase,
  opts: { by: "student" | "ai"; actorId?: string | null; reason: string; referrals?: ReferralTarget[]; systemKey?: string },
) {
  const sla = await slaHours();
  const fresh = await db.conversation.update({ where: { id: conv.id }, data: { escalated: true, escalatedAt: new Date() }, include: convInclude });
  const referrals = (opts.referrals ?? []).map((target) => ({ target, url: REFERRAL_LINKS[target] }));
  if (referrals.length) {
    await db.referral.createMany({ data: referrals.map((r) => ({ caseId: conv.caseId, target: r.target, reason: opts.reason, createdById: opts.actorId ?? null })) });
  }
  const key = opts.systemKey ?? (opts.by === "student" ? "escalatedByStudent" : "escalatedByAi");
  await postSystemMessage(fresh, { system: { key, params: { hours: sla } }, referrals }, `A team member will reply within ${sla} working hours.`);
  for (const id of await caseHandlers(fresh)) {
    await notify(id, "CHAT_ESCALATED", { key: "chatEscalated" }, `/office/cases/${conv.caseId}?tab=chat`);
  }
  await trackEvent("chat_escalated", { caseId: conv.caseId, track: conv.case.track, props: { by: opts.by, reason: opts.reason } });
  await publishConversation(fresh);
  return fresh;
}

/** Student pressed "Talk to a person". */
export async function requestHuman(user: Actor, conv: ConvWithCase) {
  assertCan(user, "chat:send", convResource(conv));
  if (conv.escalated) return conv;
  return escalate(conv, { by: "student", actorId: user.id, reason: "student_request" });
}

/** Staff hands an escalated AI conversation back to the assistant. */
export async function handBack(user: Actor, conv: ConvWithCase) {
  assertCan(user, "chat:send", convResource(conv));
  if (user.role === "STUDENT") throw new Error("Staff only");
  const fresh = await db.conversation.update({ where: { id: conv.id }, data: { escalated: false, escalatedAt: null }, include: convInclude });
  await audit(user, "chat.handBack", "Conversation", conv.id);
  await publishConversation(fresh);
  return fresh;
}

export async function setHandlerMode(user: Actor, caseId: string, mode: HandlerMode) {
  const c = await db.case.findFirst({ where: { id: caseId, deletedAt: null } });
  if (!c) throw new Error("Case not found");
  assertCan(user, "case:handlerMode", { studentId: c.studentId, assignedAgentId: c.assignedAgentId });
  if (c.handlerMode === mode) return;
  await db.case.update({ where: { id: caseId }, data: { handlerMode: mode } });
  const conv = await conversationForCase(caseId);
  await db.conversation.update({ where: { id: conv.id }, data: { handlerMode: mode } });
  await audit(user, "case.handlerMode", "Case", caseId, { from: c.handlerMode, to: mode });
  const fresh = (await loadConversation(conv.id))!;
  // Tell the student in the thread too: the label is required, the message makes the change visible in the history.
  await postSystemMessage(fresh, { system: { key: `mode.${mode}` } }, `Chat mode changed to ${mode}.`);
  await publishConversation(fresh);
}

export function isOnline(lastSeenAt: Date | null | undefined, windowMs: number) {
  return !!lastSeenAt && Date.now() - lastSeenAt.getTime() < windowMs;
}

export { can };
