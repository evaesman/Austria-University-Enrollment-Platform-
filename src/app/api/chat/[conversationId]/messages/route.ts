import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { convResource, loadConversation } from "@/server/chat/service";
import { listMessages, pendingDrafts } from "@/server/chat/queries";
import { conversationState } from "@/server/chat/state";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Polling fallback and history: ?after=ISO (newer) or ?before=ISO (older page). */
export async function GET(req: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { conversationId } = await params;
  const conv = await loadConversation(conversationId);
  if (!conv || !can(user, "chat:read", convResource(conv))) return NextResponse.json({ error: "notFound" }, { status: 404 });
  const url = new URL(req.url);
  const date = (k: string) => {
    const v = url.searchParams.get(k);
    const d = v ? new Date(v) : null;
    return d && !isNaN(d.getTime()) ? d : undefined;
  };
  const { messages, hasMore } = await listMessages(conv, user, { after: date("after"), before: date("before") });
  return NextResponse.json({
    messages,
    hasMore,
    state: await conversationState(conv),
    drafts: user.role === "STUDENT" ? [] : await pendingDrafts(conv.id),
  });
}
