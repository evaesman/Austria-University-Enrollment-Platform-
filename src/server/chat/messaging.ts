import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { assertCan, type Actor } from "@/lib/permissions";
import { trackEvent } from "@/server/analytics/track";
import { notify } from "@/server/notifications/notify";
import { getRealtime, topics } from "@/providers/realtime";
import { RESPONDERS } from "./responders";
import {
  conversationForCase, convInclude, convResource, effectiveMode, isOnline, loadConversation, postMessage, STUDENT_ONLINE_MS, validAttachments, type ConvWithCase,
} from "./service";

export const MAX_MESSAGE_LENGTH = 4000;

/**
 * A student's message: saved, then handed to the responder for the case's mode.
 * Returns the message and a function that runs the responder (callers run it after the response).
 */
export async function sendStudentMessage(user: Actor, input: { body: string; attachments?: string[]; locale?: string }) {
  const c = await db.case.findFirst({ where: { studentId: user.id, deletedAt: null }, orderBy: { createdAt: "desc" } });
  if (!c) throw new Error("No case");
  const conv = await conversationForCase(c.id);
  assertCan(user, "chat:send", convResource(conv));
  const body = input.body.trim().slice(0, MAX_MESSAGE_LENGTH);
  const attachments = await validAttachments(c.id, input.attachments ?? []);
  if (!body && !attachments.length) throw new Error("Empty message");
  const firstUnanswered = !conv.waitingSince;
  const msg = await postMessage({ conv, senderType: "STUDENT", senderId: user.id, body, attachments });
  await trackEvent("chat_message_sent", { userId: user.id, caseId: c.id, track: c.track, props: { sender: "STUDENT" } });
  const respond = async () => {
    const fresh = await loadConversation(conv.id);
    if (!fresh) return;
    const mode = await effectiveMode(fresh);
    const locale = input.locale ?? (await db.user.findUnique({ where: { id: user.id }, select: { locale: true } }))?.locale ?? "en";
    await RESPONDERS[mode].onStudentMessage({ conv: fresh, locale, firstUnanswered }, msg);
  };
  return { message: msg, conversation: conv, respond };
}

/** A staff reply or internal note. `draftId` marks an AI draft as sent as is or edited. */
export async function sendStaffMessage(
  user: Actor,
  conv: ConvWithCase,
  input: { body: string; internal?: boolean; draftId?: string | null; attachments?: string[]; humanSeconds?: number },
) {
  assertCan(user, input.internal ? "chat:internalNote" : "chat:send", convResource(conv));
  if (user.role === "STUDENT") throw new Error("Staff only");
  const body = input.body.trim().slice(0, MAX_MESSAGE_LENGTH);
  const attachments = await validAttachments(conv.caseId, input.attachments ?? []);
  if (!body && !attachments.length) throw new Error("Empty message");

  let aiMeta: Prisma.InputJsonValue | undefined;
  let usedAiLog: string | null = null;
  if (input.draftId && !input.internal) {
    const draft = await db.aiDraft.findFirst({ where: { id: input.draftId, conversationId: conv.id, status: "PENDING" } });
    if (draft) {
      const asIs = draft.body.trim() === body;
      await db.aiDraft.update({ where: { id: draft.id }, data: { status: asIs ? "SENT" : "EDITED" } });
      if (draft.aiStepLogId) {
        usedAiLog = draft.aiStepLogId;
        await db.aiStepLog.update({ where: { id: draft.aiStepLogId }, data: { outcome: asIs ? "ACCEPTED_AS_IS" : "EDITED_BY_HUMAN", humanSeconds: input.humanSeconds } });
      }
      const meta = draft.aiMeta as { sources?: unknown };
      aiMeta = { fromDraft: draft.id, draftOutcome: asIs ? "ACCEPTED_AS_IS" : "EDITED_BY_HUMAN", sources: (meta?.sources ?? []) as Prisma.InputJsonValue };
    }
  }
  const msg = await postMessage({ conv, senderType: "AGENT", senderId: user.id, body, attachments, isInternal: !!input.internal, aiMeta });
  if (!input.internal) {
    // A reply answers every pending draft for the earlier questions.
    await discardPendingDrafts(conv.id);
    await db.humanStepLog.create({ data: { caseId: conv.caseId, actorId: user.id, action: "chat.reply", humanSeconds: input.humanSeconds ?? 0, aiStepLogId: usedAiLog } });
    await trackEvent("chat_message_sent", { userId: user.id, caseId: conv.caseId, track: conv.case.track, props: { sender: "AGENT", fromDraft: !!aiMeta } });
    const student = await db.user.findUnique({ where: { id: conv.case.studentId }, select: { lastSeenAt: true } });
    if (!isOnline(student?.lastSeenAt, STUDENT_ONLINE_MS)) {
      await notify(conv.case.studentId, "CHAT_REPLY", { key: "chatReply", params: { name: (await db.user.findUnique({ where: { id: user.id }, select: { name: true } }))?.name ?? "" } }, "/app/chat");
      await getRealtime().publish(topics.user(conv.case.studentId), { type: "badges" });
    }
  }
  await audit(user, input.internal ? "chat.internalNote" : "chat.reply", "Message", msg.id);
  return msg;
}

async function discardPendingDrafts(conversationId: string) {
  const pending = await db.aiDraft.findMany({ where: { conversationId, status: "PENDING" } });
  for (const d of pending) {
    await db.aiDraft.update({ where: { id: d.id }, data: { status: "DISCARDED" } });
    if (d.aiStepLogId) await db.aiStepLog.update({ where: { id: d.aiStepLogId }, data: { outcome: "REJECTED" } });
  }
  if (pending.length) await getRealtime().publish(topics.conversation(conversationId), { type: "draft", conversationId });
}

export async function discardDraft(user: Actor, draftId: string) {
  const draft = await db.aiDraft.findUnique({ where: { id: draftId }, include: { conversation: { include: convInclude } } });
  if (!draft || draft.status !== "PENDING") return;
  assertCan(user, "chat:send", convResource(draft.conversation));
  if (user.role === "STUDENT") throw new Error("Staff only");
  await db.aiDraft.update({ where: { id: draft.id }, data: { status: "DISCARDED" } });
  if (draft.aiStepLogId) await db.aiStepLog.update({ where: { id: draft.aiStepLogId }, data: { outcome: "REJECTED" } });
  await audit(user, "chat.discardDraft", "AiDraft", draft.id);
  await getRealtime().publish(topics.conversation(draft.conversationId), { type: "draft", conversationId: draft.conversationId });
}
