import { NextResponse, after } from "next/server";
import { DocumentType } from "@prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { rateLimit } from "@/lib/rate-limit";
import { MAX_UPLOAD_BYTES, safeFileName, scanFile, sniffMime } from "@/server/documents/files";
import { runDocumentCheck, storeUpload } from "@/server/documents/service";

export const runtime = "nodejs";

const err = (code: string, status: number) => NextResponse.json({ ok: false, error: code }, { status });

/** multipart/form-data: file, type (DocumentType), itemId? , caseId? (staff uploading for a student). */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return err("unauthorized", 401);
  if (!rateLimit(`upload:${user.id}`, 30, 60_000).ok) return err("rateLimited", 429);

  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_UPLOAD_BYTES + 64 * 1024) return err("tooLarge", 413);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return err("badRequest", 400);
  }
  const file = form.get("file");
  const type = String(form.get("type") || "");
  const itemId = (form.get("itemId") as string | null) || null;
  const caseIdParam = (form.get("caseId") as string | null) || null;
  if (!(file instanceof File)) return err("noFile", 400);
  if (!(Object.values(DocumentType) as string[]).includes(type)) return err("badType", 400);
  if (file.size > MAX_UPLOAD_BYTES) return err("tooLarge", 413);

  const c = caseIdParam
    ? await db.case.findFirst({ where: { id: caseIdParam, deletedAt: null } })
    : await db.case.findFirst({ where: { studentId: user.id, deletedAt: null }, orderBy: { createdAt: "desc" } });
  if (!c || !can(user, "document:upload", { studentId: c.studentId, assignedAgentId: c.assignedAgentId })) return err("forbidden", 403);
  if (itemId && !(await db.checklistItem.findFirst({ where: { id: itemId, caseId: c.id } }))) return err("badItem", 400);

  const buffer = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(buffer);
  if (!mime) return err("badFormat", 415);
  const scan = await scanFile(buffer);
  if (!scan.clean) return err("infected", 422);

  const { documentId, versionId } = await storeUpload({
    caseId: c.id,
    type: type as DocumentType,
    itemId,
    file: { buffer, name: safeFileName(file.name), mime },
    actor: user,
  });
  // The AI check runs after the response is sent; the vault page polls for the result.
  after(() => runDocumentCheck(versionId).catch((e) => console.error("[doc-check]", e)));
  return NextResponse.json({ ok: true, documentId, versionId });
}
