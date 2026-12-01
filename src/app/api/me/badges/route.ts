import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { badgesFor } from "@/server/chat/badges";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await badgesFor(user));
}
