import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { isStaff } from "@/lib/permissions";
import { getRealtime, topics } from "@/providers/realtime";
import { badgesFor } from "@/server/chat/badges";
import { SSE_HEADERS, sseStream } from "@/server/chat/sse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Per-user stream: badge counts and inbox changes. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const subs = [topics.user(user.id), ...(isStaff(user.role) ? [topics.staff] : [])];
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stream = sseStream(req.signal, async (send) => {
    send("badges", await badgesFor(user));
    const unsub = await getRealtime().subscribe(subs, (_t, ev) => {
      if (ev.type === "inbox") send("inbox", { conversationId: ev.conversationId });
      if (ev.type === "badges" || ev.type === "inbox") {
        // Coalesce bursts (a message triggers several events).
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          badgesFor(user).then((b) => send("badges", b)).catch(() => {});
        }, 150);
      }
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsub();
    };
  });
  return new Response(stream, { headers: SSE_HEADERS });
}
