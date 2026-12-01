import type { HandlerMode } from "@prisma/client";
import { isFeatureEnabled } from "@/server/config/values";
import { resolveMode } from "./guardrails";
import type { ConvWithCase } from "./service";

export type ConversationState = { id: string; mode: HandlerMode; caseMode: HandlerMode; flagOverride: boolean; escalated: boolean };

export async function conversationState(conv: ConvWithCase): Promise<ConversationState> {
  const flag = await isFeatureEnabled("chat.ai_autoreply");
  return { id: conv.id, mode: resolveMode(conv.case.handlerMode, flag), caseMode: conv.case.handlerMode, flagOverride: flag, escalated: conv.escalated };
}
