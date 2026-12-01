import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { convResource, loadConversation, markRead } from "@/server/chat/service";

export const runtime = "nodejs";

export async function POST(_req: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { conversationId } = await params;
  const conv = await loadConversation(conversationId);
  if (!conv || !can(user, "chat:read", convResource(conv))) return NextResponse.json({ error: "notFound" }, { status: 404 });
  await markRead(user, conv);
  return NextResponse.json({ ok: true });
}
