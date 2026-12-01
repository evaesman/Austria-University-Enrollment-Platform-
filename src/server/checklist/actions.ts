"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { assertCan } from "@/lib/permissions";

/** Students may mark only non-document items done; document items finish when a human approves the document. */
export async function setChecklistItemDone(itemId: string, done: boolean) {
  const id = z.string().cuid().parse(itemId);
  const user = await requireUser(["STUDENT"]);
  const item = await db.checklistItem.findUniqueOrThrow({ where: { id }, include: { case: { select: { studentId: true } } } });
  assertCan(user, "checklist:studentComplete", { studentId: item.case.studentId });
  if (item.category === "DOCUMENT" || item.requiredDocumentType) return { ok: false as const, error: "documentItem" };
  if (item.status === "NOT_APPLICABLE") return { ok: false as const, error: "notApplicable" };
  await db.checklistItem.update({ where: { id }, data: { status: done ? "DONE" : "TODO" } });
  revalidatePath("/[locale]/app", "layout");
  return { ok: true as const };
}
