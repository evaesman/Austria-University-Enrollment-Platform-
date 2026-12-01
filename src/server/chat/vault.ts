import { db } from "@/lib/db";

/** Current versions of a case's documents, for "attach from vault". */
export async function vaultDocsForCase(caseId: string) {
  const docs = await db.document.findMany({
    where: { caseId, deletedAt: null, currentVersionId: { not: null } },
    include: { currentVersion: { select: { id: true, fileName: true } } },
    orderBy: { updatedAt: "desc" },
  });
  return docs.filter((d) => d.currentVersion).map((d) => ({ versionId: d.currentVersion!.id, documentId: d.id, fileName: d.currentVersion!.fileName, type: d.type }));
}
