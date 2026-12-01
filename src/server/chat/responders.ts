import type { HandlerMode, Message, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getConfigNumber } from "@/server/config/values";
import { notify } from "@/server/notifications/notify";
import { getAIProvider, AIUnavailableError, type ChatContextData, type ChatReplyOutput } from "@/providers/ai";
import { getRealtime, topics } from "@/providers/realtime";
import { isWithinWorkingHours, parseWorkingHours } from "@/lib/working-hours";
import { buildChatContext } from "./context";
import { detectSensitiveTopic, postCheck, REFERRAL_LINKS, referralsFor, type SensitiveTopic } from "./guardrails";
import { caseHandlers, escalate, isOnline, postMessage, postSystemMessage, slaHours, STAFF_ONLINE_MS, type ConvWithCase } from "./service";

/**
 * Responder architecture (section 7.4). The UI and data model are the same in every mode; only the
 * responder that reacts to a student message changes.
 */
export type ChatContext = { conv: ConvWithCase; locale: string; firstUnanswered: boolean };
export type ResponderResult = { action: "notified" | "drafted" | "replied" | "escalated" | "none"; detail?: string };

export interface ChatResponder {
  mode: HandlerMode;
  onStudentMessage(ctx: ChatContext, msg: Message): Promise<ResponderResult>;
}

/** Tell the handlers about a new question (once per unanswered stretch, so a burst of messages sends one email). */
async function notifyHandlers(ctx: ChatContext) {
  if (!ctx.firstUnanswered) return;
  const student = await db.user.findUnique({ where: { id: ctx.conv.case.studentId }, select: { name: true } });
  for (const id of await caseHandlers(ctx.conv)) {
    await notify(id, "CHAT_MESSAGE", { key: "newStudentMessage", params: { name: student?.name ?? "" } }, `/office/cases/${ctx.conv.caseId}?tab=chat`);
  }
}

/** Outside the agent's working hours (and the agent is not online), tell the student when to expect a reply. */
async function afterHoursNotice(ctx: ChatContext) {
  if (!ctx.firstUnanswered) return;
  const agent = ctx.conv.case.assignedAgentId
    ? await db.user.findUnique({ where: { id: ctx.conv.case.assignedAgentId }, select: { lastSeenAt: true, agentProfile: { select: { workingHours: true } } } })
    : null;
  const hours = parseWorkingHours(agent?.agentProfile?.workingHours);
  if (isWithinWorkingHours(hours) || isOnline(agent?.lastSeenAt, STAFF_ONLINE_MS)) return;
  await postSystemMessage(
    ctx.conv,
    { system: { key: "afterHours", params: { hours: await slaHours(), start: hours.start, end: hours.end } } },
    "Our team is offline right now. We'll reply on the next working day.",
  );
}

export const HumanResponder: ChatResponder = {
  mode: "HUMAN",
  async onStudentMessage(ctx) {
    await notifyHandlers(ctx);
    await afterHoursNotice(ctx);
    return { action: "notified" };
  },
};

// ───────────────────────────── AI helpers ─────────────────────────────

async function history(conv: ConvWithCase, beforeId: string) {
  const rows = await db.message.findMany({
    where: { conversationId: conv.id, isInternal: false, deletedAt: null, senderType: { not: "SYSTEM" }, id: { not: beforeId } },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { senderType: true, body: true },
  });
  return rows.reverse().map((r) => ({ role: r.senderType === "STUDENT" ? ("student" as const) : r.senderType === "AI" ? ("ai" as const) : ("staff" as const), text: r.body }));
}

type AiAttempt =
  | { ok: true; out: ChatReplyOutput; context: ChatContextData; log: { id: string }; check: ReturnType<typeof postCheck> }
  | { ok: false; reason: string; log: { id: string } };

async function askAI(ctx: ChatContext, msg: Message, mode: HandlerMode): Promise<AiAttempt> {
  const provider = getAIProvider();
  const context = await buildChatContext(ctx.conv.caseId, ctx.locale);
  try {
    const res = await provider.chatReply({ locale: ctx.locale, question: msg.body, history: await history(ctx.conv, msg.id), context });
    const check = postCheck(res.data.reply, JSON.stringify(context));
    const log = await db.aiStepLog.create({
      data: {
        caseId: ctx.conv.caseId,
        step: "CHAT_REPLY",
        provider: provider.name,
        model: res.model,
        inputTokens: res.usage.inputTokens,
        outputTokens: res.usage.outputTokens,
        latencyMs: res.latencyMs,
        meta: { messageId: msg.id, mode, confidence: res.data.confidence, needsHuman: res.data.needsHuman, reason: res.data.reason, usedSources: res.data.usedSources, postCheck: check } as Prisma.InputJsonValue,
      },
    });
    return { ok: true, out: res.data, context, log, check };
  } catch (e) {
    const reason = e instanceof AIUnavailableError ? e.reason : "api_error";
    console.error("[chat-ai]", (e as Error).message);
    const log = await db.aiStepLog.create({
      data: { caseId: ctx.conv.caseId, step: "CHAT_REPLY", provider: provider.name, model: provider.model, outcome: "ESCALATED", meta: { messageId: msg.id, mode, error: reason } },
    });
    return { ok: false, reason, log };
  }
}

/** Source ids → what the agent and student see ("Based on rule: … (checked …)"). */
function citedSources(context: ChatContextData, ids: string[]) {
  return ids.map((id) => context.sources.find((s) => s.id === id)).filter(Boolean) as ChatContextData["sources"];
}

async function logGuardrail(ctx: ChatContext, msg: Message, mode: HandlerMode, topic: SensitiveTopic) {
  return db.aiStepLog.create({
    data: { caseId: ctx.conv.caseId, step: "CHAT_REPLY", provider: "guardrail", model: "sensitive-topic-v1", outcome: "ESCALATED", meta: { messageId: msg.id, mode, topic } },
  });
}

// ───────────────────────────── Assisted ─────────────────────────────

export const AssistedResponder: ChatResponder = {
  mode: "AI_ASSISTED",
  async onStudentMessage(ctx, msg) {
    await notifyHandlers(ctx);
    const topic = detectSensitiveTopic(msg.body);
    if (topic) {
      // No AI draft on sensitive topics; staff get a note suggesting a referral.
      await logGuardrail(ctx, msg, "AI_ASSISTED", topic);
      await postSystemMessage(
        ctx.conv,
        { system: { key: "sensitiveNote", params: { topic } }, referrals: referralsFor(topic).map((target) => ({ target, url: REFERRAL_LINKS[target] })) },
        `Sensitive topic (${topic}): no AI draft. Consider a referral.`,
        { internal: true },
      );
      return { action: "none", detail: topic };
    }
    const r = await askAI(ctx, msg, "AI_ASSISTED");
    if (!r.ok) return { action: "none", detail: r.reason };
    const draft = await db.aiDraft.create({
      data: {
        conversationId: ctx.conv.id,
        replyToMessageId: msg.id,
        body: r.out.reply,
        aiStepLogId: r.log.id,
        aiMeta: {
          confidence: r.out.confidence,
          needsHuman: r.out.needsHuman,
          reason: r.out.reason,
          sources: citedSources(r.context, r.out.usedSources),
          postCheck: r.check,
        } as Prisma.InputJsonValue,
      },
    });
    await db.aiStepLog.update({ where: { id: r.log.id }, data: { meta: { ...(await logMeta(r.log.id)), draftId: draft.id } } });
    await getRealtime().publish(topics.conversation(ctx.conv.id), { type: "draft", conversationId: ctx.conv.id });
    return { action: "drafted" };
  },
};

async function logMeta(id: string) {
  const l = await db.aiStepLog.findUnique({ where: { id }, select: { meta: true } });
  return (l?.meta ?? {}) as Record<string, unknown>;
}

// ───────────────────────────── Autonomous ─────────────────────────────

export const AutonomousResponder: ChatResponder = {
  mode: "AI_AUTONOMOUS",
  async onStudentMessage(ctx, msg) {
    // Once a person has taken over, the assistant stays quiet until staff hand the conversation back.
    if (ctx.conv.escalated) {
      await notifyHandlers(ctx);
      return { action: "notified" };
    }
    const topic = detectSensitiveTopic(msg.body);
    if (topic) {
      await logGuardrail(ctx, msg, "AI_AUTONOMOUS", topic);
      await escalate(ctx.conv, { by: "ai", reason: `sensitive:${topic}`, referrals: referralsFor(topic), systemKey: "sensitiveEscalation" });
      return { action: "escalated", detail: topic };
    }
    const r = await askAI(ctx, msg, "AI_AUTONOMOUS");
    const threshold = await getConfigNumber("ai.autonomousConfidenceThreshold", 0.8);
    let why: string | null = null;
    if (!r.ok) why = `ai_unavailable:${r.reason}`;
    else if (r.out.needsHuman || !r.out.reply.trim()) why = "needs_human";
    else if (r.out.confidence < threshold) why = "low_confidence";
    else if (!r.check.ok) why = "post_check";
    if (why !== null || !r.ok) {
      if (r.ok) await db.aiStepLog.update({ where: { id: r.log.id }, data: { outcome: "ESCALATED", meta: { ...(await logMeta(r.log.id)), escalation: why } } });
      await escalate(ctx.conv, { by: "ai", reason: why ?? "unknown" });
      return { action: "escalated", detail: why ?? undefined };
    }
    const sources = citedSources(r.context, r.out.usedSources);
    const sent = await postMessage({
      conv: ctx.conv,
      senderType: "AI",
      body: r.out.reply,
      aiMeta: { confidence: r.out.confidence, sources, aiStepLogId: r.log.id } as Prisma.InputJsonValue,
    });
    // Sent without a person in between: counts as accepted as is for the AI share.
    await db.aiStepLog.update({ where: { id: r.log.id }, data: { outcome: "ACCEPTED_AS_IS", meta: { ...(await logMeta(r.log.id)), autoSent: true, sentMessageId: sent.id } } });
    return { action: "replied" };
  },
};

export const RESPONDERS: Record<HandlerMode, ChatResponder> = {
  HUMAN: HumanResponder,
  AI_ASSISTED: AssistedResponder,
  AI_AUTONOMOUS: AutonomousResponder,
};
