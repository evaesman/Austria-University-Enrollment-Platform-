import { PassThrough, Readable } from "node:stream";
import { ZipArchive } from "archiver";
import { db } from "@/lib/db";
import { getStorage } from "@/providers/storage";

export const DELETION_GRACE_DAYS = 7;

/** Everything we hold about a student, as plain JSON (no secrets, no internal staff notes). */
export async function collectUserData(userId: string) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, email: true, name: true, role: true, locale: true, emailVerified: true, createdAt: true, deletionRequestedAt: true, keepDocuments: true, profile: true },
  });
  const cases = await db.case.findMany({
    where: { studentId: userId },
    include: {
      checklist: { where: { deletedAt: null }, select: { title: true, category: true, status: true, dueAt: true, ruleKey: true, note: true, createdAt: true } },
      documents: {
        include: {
          versions: {
            select: { id: true, fileName: true, mimeType: true, sizeBytes: true, sha256: true, createdAt: true, checks: { select: { source: true, result: true, findings: true, extracted: true, createdAt: true } } },
            orderBy: { createdAt: "asc" },
          },
        },
      },
      targetProgram: { select: { name: true, degree: true, university: { select: { name: true } } } },
      targetErasmusPartner: { select: { hostUniversityName: true, country: true } },
      package: { select: { track: true, tier: true } },
    },
  });
  const caseIds = cases.map((c) => c.id);
  const [notifications, quizResults, analytics, chat, forms, requests, bookings, orders] = await Promise.all([
    db.notification.findMany({ where: { userId }, select: { kind: true, title: true, href: true, readAt: true, createdAt: true } }),
    db.quizResult.findMany({ where: { userId } }),
    db.analyticsEvent.count({ where: { userId } }),
    // Internal staff notes are not part of the student's data.
    db.message.findMany({
      where: { conversation: { caseId: { in: caseIds } }, isInternal: false, deletedAt: null },
      select: { senderType: true, body: true, attachments: true, readAt: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    db.formDraft.findMany({ where: { caseId: { in: caseIds } }, select: { kind: true, status: true, data: true, returnNote: true, submittedAt: true, createdAt: true, updatedAt: true } }),
    db.requestTicket.findMany({
      where: { caseId: { in: caseIds }, deletedAt: null },
      select: { type: true, status: true, body: true, createdAt: true, messages: { select: { body: true, attachments: true, createdAt: true, author: { select: { name: true, role: true } } }, orderBy: { createdAt: "asc" } } },
    }),
    db.booking.findMany({ where: { userId }, select: { status: true, question: true, createdAt: true, slot: { select: { startsAt: true, endsAt: true } } } }),
    db.order.findMany({
      where: { caseId: { in: caseIds } },
      select: {
        totalCents: true, currency: true, status: true, createdAt: true, package: { select: { track: true, tier: true } },
        payments: { select: { kind: true, amountCents: true, status: true, dueAt: true, paidAt: true, invoice: { select: { number: true, issuedAt: true } } } },
      },
    }),
  ]);
  return { exportedAt: new Date().toISOString(), user, cases, notifications, quizResults, analyticsEventCount: analytics, chat, forms, requests, bookings, orders };
}

/** ZIP stream: data.json plus every uploaded file version under documents/. */
export async function buildExportZip(userId: string): Promise<ReadableStream<Uint8Array>> {
  const data = await collectUserData(userId);
  const archive = new ZipArchive({ zlib: { level: 6 } });
  const out = new PassThrough();
  archive.pipe(out);
  archive.append(JSON.stringify(data, null, 2), { name: "data.json" });
  archive.append(
    "This archive contains the data Study Austria holds about you: data.json (profile, case, checklist, document checks, notifications) and your uploaded files.\n",
    { name: "README.txt" },
  );
  (async () => {
    try {
      const storage = getStorage();
      for (const c of data.cases) {
        for (const d of c.documents) {
          for (const [i, v] of d.versions.entries()) {
            const full = await db.documentVersion.findUnique({ where: { id: v.id }, select: { storageKey: true } });
            if (!full) continue;
            try {
              archive.append(await storage.get(full.storageKey), { name: `documents/${d.type}/v${i + 1}-${v.fileName}` });
            } catch (e) {
              archive.append(`File could not be read: ${String(e)}`, { name: `documents/${d.type}/v${i + 1}-${v.fileName}.missing.txt` });
            }
          }
        }
      }
      await archive.finalize();
    } catch (e) {
      archive.abort();
      out.destroy(e as Error);
    }
  })();
  return Readable.toWeb(out) as ReadableStream<Uint8Array>;
}

/**
 * Deletes accounts whose grace period has passed: files are removed from storage, documents and the profile
 * are deleted, the user row is anonymised (kept so audit logs and invoices stay consistent).
 * Chat, form and request content is deleted too. Orders, payments and invoices are kept (the case is only
 * soft-deleted): Austrian law requires keeping invoices for 7 years. Called by the daily `retention` cron job.
 */
export async function purgeDueAccountDeletions(now = new Date()) {
  const cutoff = new Date(now.getTime() - DELETION_GRACE_DAYS * 86_400_000);
  const due = await db.user.findMany({ where: { deletionRequestedAt: { lte: cutoff }, deletedAt: null, role: "STUDENT" }, select: { id: true } });
  const storage = getStorage();
  for (const u of due) {
    const versions = await db.documentVersion.findMany({ where: { document: { case: { studentId: u.id } } }, select: { storageKey: true } });
    for (const v of versions) await storage.delete(v.storageKey).catch(() => {});
    await db.$transaction([
      db.document.deleteMany({ where: { case: { studentId: u.id } } }),
      db.message.deleteMany({ where: { conversation: { case: { studentId: u.id } } } }),
      db.aiDraft.deleteMany({ where: { conversation: { case: { studentId: u.id } } } }),
      db.formDraft.deleteMany({ where: { case: { studentId: u.id } } }),
      db.requestTicket.deleteMany({ where: { case: { studentId: u.id } } }),
      db.telegramLinkCode.deleteMany({ where: { userId: u.id } }),
      db.case.updateMany({ where: { studentId: u.id }, data: { deletedAt: now, stage: "CLOSED", closedAt: now } }),
      db.studentProfile.deleteMany({ where: { userId: u.id } }),
      db.notification.deleteMany({ where: { userId: u.id } }),
      db.session.deleteMany({ where: { userId: u.id } }),
      db.account.deleteMany({ where: { userId: u.id } }),
      db.user.update({
        where: { id: u.id },
        data: { email: `deleted+${u.id}@deleted.invalid`, name: "", passwordHash: null, telegramChatId: null, image: null, deletedAt: now },
      }),
    ]);
  }
  return { purged: due.length };
}
