import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { can, isStaff } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { getStorage } from "@/providers/storage";

export const runtime = "nodejs";

/** Permission check → audit (staff views) → redirect to a 5-minute signed URL. */
export async function GET(req: Request, { params }: { params: Promise<{ versionId: string }> }) {
  const { versionId } = await params;
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const v = await db.documentVersion.findUnique({
    where: { id: versionId },
    include: { document: { include: { case: { select: { studentId: true, assignedAgentId: true } } } } },
  });
  if (!v || v.document.deletedAt || !can(user, "document:read", v.document.case)) return new NextResponse("Not found", { status: 404 });

  const download = new URL(req.url).searchParams.get("download") === "1";
  if (isStaff(user.role)) await audit(user, download ? "document.download" : "document.view", "DocumentVersion", v.id, { documentId: v.documentId });
  const url = await getStorage().signedUrl(v.storageKey, { fileName: v.fileName, contentType: v.mimeType, download });
  return NextResponse.redirect(new URL(url, req.url), { status: 302, headers: { "Cache-Control": "no-store" } });
}
