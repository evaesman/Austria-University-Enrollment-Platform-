"use server";
import { after } from "next/server";
import { z } from "zod";
import { HandlerMode } from "@prisma/client";
import { requireUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { listMessages, type ChatMessage } from "./queries";
import { discardDraft, MAX_MESSAGE_LENGTH, sendStaffMessage, sendStudentMessage } from "./messaging";
import { handBack, loadConversation, requestHuman, setHandlerMode } from "./service";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const sendSchema = z.object({
  body: z.string().max(MAX_MESSAGE_LENGTH),
  attachments: z.array(z.string()).max(10).default([]),
  /** Language the student is using right now; AI replies use it. */
  locale: z.enum(["ru", "uk", "en", "de"]).optional(),
});

function fail(e: unknown): { ok: false; error: string } {
  const msg = (e as Error).message ?? "error";
  if (/Not allowed|Forbidden|Staff only/.test(msg)) return { ok: false, error: "forbidden" };
  if (/Empty/.test(msg)) return { ok: false, error: "empty" };
  console.error("[chat]", e);
  return { ok: false, error: "failed" };
}

export async function sendStudentMessageAction(raw: unknown): Promise<Result<{ message: ChatMessage }>> {
  try {
    const user = await requireUser(["STUDENT"]);
    if (!rateLimit(`chat:${user.id}`, 20, 60_000).ok) return { ok: false, error: "rateLimited" };
    const input = sendSchema.parse(raw);
    const { message, conversation, respond } = await sendStudentMessage(user, input);
    // The responder (notify / AI draft / AI reply) runs after the response so the student's message shows at once.
    after(() => respond().catch((e) => console.error("[chat-responder]", e)));
    const { messages } = await listMessages(conversation, user, { ids: [message.id] });
    return { ok: true, message: messages[0] };
  } catch (e) {
    return fail(e);
  }
}

const staffSchema = sendSchema.extend({
  conversationId: z.string(),
  internal: z.boolean().default(false),
  draftId: z.string().nullish(),
  humanSeconds: z.number().int().min(0).max(86_400).optional(),
});

export async function sendStaffMessageAction(raw: unknown): Promise<Result<{ message: ChatMessage }>> {
  try {
    const user = await requireUser(["AGENT", "SENIOR_AGENT", "ADMIN"]);
    const input = staffSchema.parse(raw);
    const conv = await loadConversation(input.conversationId);
    if (!conv) return { ok: false, error: "notFound" };
    const msg = await sendStaffMessage(user, conv, input);
    const { messages } = await listMessages(conv, user, { ids: [msg.id] });
    return { ok: true, message: messages[0] };
  } catch (e) {
    return fail(e);
  }
}

export async function discardDraftAction(draftId: string): Promise<Result> {
  try {
    const user = await requireUser(["AGENT", "SENIOR_AGENT", "ADMIN"]);
    await discardDraft(user, z.string().parse(draftId));
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function requestHumanAction(conversationId: string): Promise<Result> {
  try {
    const user = await requireUser(["STUDENT"]);
    const conv = await loadConversation(z.string().parse(conversationId));
    if (!conv) return { ok: false, error: "notFound" };
    await requestHuman(user, conv);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function handBackAction(conversationId: string): Promise<Result> {
  try {
    const user = await requireUser(["AGENT", "SENIOR_AGENT", "ADMIN"]);
    const conv = await loadConversation(z.string().parse(conversationId));
    if (!conv) return { ok: false, error: "notFound" };
    await handBack(user, conv);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setHandlerModeAction(caseId: string, mode: string): Promise<Result> {
  try {
    const user = await requireUser(["SENIOR_AGENT", "ADMIN"]);
    await setHandlerMode(user, z.string().parse(caseId), z.nativeEnum(HandlerMode).parse(mode));
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
