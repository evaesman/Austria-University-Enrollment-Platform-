"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { assertCan, can } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { reviewDocument, RETURN_REASONS } from "./service";

/** Students may remove a document unless it is approved (the history stays for staff). */
export async function deleteDocumentAction(documentId: string) {
  const user = await requireUser();
  const doc = await db.document.findUnique({ where: { id: documentId }, include: { case: { select: { studentId: true, assignedAgentId: true } } } });
  if (!doc || doc.deletedAt || !can(user, "document:upload", doc.case)) return { ok: false as const, error: "notFound" };
  if (doc.status === "APPROVED") return { ok: false as const, error: "approved" };
  await db.$transaction([
    db.document.update({ where: { id: documentId }, data: { deletedAt: new Date() } }),
    db.checklistItem.updateMany({
      where: { caseId: doc.caseId, requiredDocumentType: doc.type, deletedAt: null, status: { in: ["IN_REVIEW", "BLOCKED"] } },
      data: { status: "TODO" },
    }),
  ]);
  await audit(user, "document.delete", "Document", documentId);
  revalidatePath("/[locale]/app", "layout");
  return { ok: true as const };
}

const reviewSchema = z.object({
  documentId: z.string().min(1),
  decision: z.enum(["APPROVE", "RETURN"]),
  note: z.string().trim().max(2000).optional(),
  humanSeconds: z.number().int().min(0).max(86_400).optional(),
  /** Comment templates used for a return (analytics: top return reasons). */
  reasons: z.array(z.enum(RETURN_REASONS)).max(10).optional(),
});

export async function reviewDocumentAction(raw: z.input<typeof reviewSchema>) {
  const user = await requireUser();
  const input = reviewSchema.parse(raw);
  const doc = await db.document.findUnique({ where: { id: input.documentId }, include: { case: { select: { studentId: true, assignedAgentId: true } } } });
  if (!doc) return { ok: false as const, error: "notFound" };
  assertCan(user, "document:review", doc.case);
  if (input.decision === "RETURN" && !input.note) return { ok: false as const, error: "noteRequired" };
  if (!["AI_FLAGGED", "IN_HUMAN_REVIEW", "UPLOADED", "AI_CHECKING"].includes(doc.status)) return { ok: false as const, error: "notReviewable" };
  await reviewDocument({ documentId: doc.id, decision: input.decision, note: input.note || null, actor: user, humanSeconds: input.humanSeconds, reasons: input.reasons });
  revalidatePath("/[locale]/office", "layout");
  return { ok: true as const };
}
