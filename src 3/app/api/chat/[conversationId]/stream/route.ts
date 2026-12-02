import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { getRealtime, topics } from "@/providers/realtime";
import { convResource, loadConversation } from "@/server/chat/service";
import { listMessages, pendingDrafts } from "@/server/chat/queries";
import { conversationState } from "@/server/chat/state";
import { SSE_HEADERS, sseStream } from "@/server/chat/sse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Live conversation updates. Events carry ids only; each subscriber loads what they may see. */
export async function GET(req: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { conversationId } = await params;
  const conv = await loadConversation(conversationId);
  if (!conv || !can(user, "chat:read", convResource(conv))) return NextResponse.json({ error: "notFound" }, { status: 404 });
  const staff = user.role !== "STUDENT";

  const stream = sseStream(
    req.signal,
    async (send) => {
      send("ready", { at: new Date().toISOString() });
      return getRealtime().subscribe([topics.conversation(conv.id)], async (_topic, ev) => {
        try {
          if (ev.type === "message") {
            if (ev.internal && !staff) return;
            const { messages } = await listMessages(conv, user, { ids: [ev.messageId] });
            if (messages[0]) send("message", messages[0]);
          } else if (ev.type === "read") {
            send("read", { by: ev.by });
          } else if (ev.type === "conversation") {
            const fresh = await loadConversation(conv.id);
            if (fresh) send("state", await conversationState(fresh));
          } else if (ev.type === "draft" && staff) {
            send("drafts", await pendingDrafts(conv.id));
          }
        } catch (e) {
          console.error("[chat-stream]", (e as Error).message);
        }
      });
    },
    { onPing: () => db.user.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } }).then(() => undefined) },
  );
  await db.user.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } });
  return new Response(stream, { headers: SSE_HEADERS });
}
