import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { can } from "@/lib/permissions";

export const runtime = "nodejs";

/** Cheap poll target for pages waiting on the AI check: a signature of the case's document statuses. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const caseId = new URL(req.url).searchParams.get("caseId");
  const c = caseId
    ? await db.case.findUnique({ where: { id: caseId }, select: { id: true, studentId: true, assignedAgentId: true } })
    : await db.case.findFirst({ where: { studentId: user.id, deletedAt: null }, orderBy: { createdAt: "desc" }, select: { id: true, studentId: true, assignedAgentId: true } });
  if (!c || !can(user, "document:read", c)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const docs = await db.document.findMany({ where: { caseId: c.id, deletedAt: null }, select: { id: true, status: true }, orderBy: { id: "asc" } });
  return NextResponse.json({ signature: docs.map((d) => `${d.id}:${d.status}`).join(",") }, { headers: { "Cache-Control": "no-store" } });
}
