import { db } from "@/lib/db";
import { getStorage } from "@/providers/storage";
import { audit } from "@/lib/audit";
import { purgeDueAccountDeletions } from "@/server/account/data";

export const RETENTION_MONTHS = 12;

/**
 * Daily: deletes the documents (files and records) of cases closed more than 12 months ago,
 * unless the student chose to keep them. Then purges accounts whose deletion grace period ended.
 */
export async function runRetention(now = new Date()) {
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - RETENTION_MONTHS);
  const cases = await db.case.findMany({
    where: { stage: "CLOSED", closedAt: { lte: cutoff }, student: { keepDocuments: false }, documents: { some: {} } },
    select: { id: true },
  });
  const storage = getStorage();
  let files = 0;
  for (const c of cases) {
    const versions = await db.documentVersion.findMany({ where: { document: { caseId: c.id } }, select: { storageKey: true } });
    for (const v of versions) {
      await storage.delete(v.storageKey).catch((e) => console.error("[retention] delete failed", v.storageKey, e));
      files++;
    }
    await db.document.deleteMany({ where: { caseId: c.id } });
    await audit(null, "retention.documents_deleted", "Case", c.id, { files: versions.length });
  }
  const accounts = await purgeDueAccountDeletions(now);
  return { cases: cases.length, files, accountsPurged: accounts.purged };
}
