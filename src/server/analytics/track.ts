import { db } from "@/lib/db";
import type { Prisma, Track } from "@prisma/client";

export const ANALYTICS_EVENTS = [
  "page_view", "quiz_started", "quiz_completed", "free_checklist_generated", "call_booked", "signup",
  "package_selected", "payment_part1_paid", "document_uploaded", "document_approved", "document_returned",
  "form_approved", "case_stage_changed", "chat_message_sent", "chat_escalated", "payment_part2_paid",
] as const;
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

export async function trackEvent(
  name: AnalyticsEventName,
  data: { userId?: string | null; anonId?: string | null; caseId?: string | null; track?: Track | null; path?: string; props?: Prisma.InputJsonValue } = {},
) {
  try {
    await db.analyticsEvent.create({
      data: {
        name,
        userId: data.userId ?? null,
        anonId: data.anonId ?? null,
        caseId: data.caseId ?? null,
        track: data.track ?? null,
        path: data.path,
        props: data.props,
      },
    });
  } catch (err) {
    console.error("[analytics] failed", err);
  }
}
