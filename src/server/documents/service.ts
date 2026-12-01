import crypto from "node:crypto";
import type { AiOutcome, CheckResult, DocumentStatus, DocumentType, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getStorage } from "@/providers/storage";
import { AIUnavailableError, getAIProvider, type DocCheckOutput } from "@/providers/ai";
import { semesterEnd } from "@/lib/semester";
import { applyRulesToCase } from "@/server/rules/service";
import { trackEvent } from "@/server/analytics/track";
import { notify } from "@/server/notifications/notify";
import { audit } from "@/lib/audit";
import type { Actor } from "@/lib/permissions";
import { compareNames } from "./names";
import { EXT, type AllowedMime } from "./files";

/** `message` is the fallback text; the UI shows a translated text for known codes using `params`. */
export type Finding = { code: string; severity: "INFO" | "WARN" | "FAIL"; message: string; field?: string; params?: Record<string, string> };

/** Identity documents: never sent to an external AI unless explicitly allowed (no passport numbers to the AI). */
const ID_DOCUMENTS: DocumentType[] = ["PASSPORT", "DISPLACED_ID"];
/** Documents where the holder's name is not expected to match the passport, or carries no holder name. */
const NO_NAME_CHECK: DocumentType[] = ["NAME_CHANGE", "BIRTH_CERTIFICATE", "CV", "MOTIVATION_LETTER", "LEARNING_AGREEMENT", "ACCOMMODATION", "OTHER"];

/** Statuses after which nothing waits on the student or the AI. */
const OPEN_ITEM: Prisma.ChecklistItemWhereInput = { deletedAt: null, status: { notIn: ["NOT_APPLICABLE"] } };

// ───────────────────────────── Upload ─────────────────────────────

export async function storeUpload(args: {
  caseId: string;
  type: DocumentType;
  itemId?: string | null;
  file: { buffer: Buffer; name: string; mime: AllowedMime };
  actor: Actor;
}) {
  const { caseId, type, file, actor } = args;
  const sha256 = crypto.createHash("sha256").update(file.buffer).digest("hex");
  const key = `cases/${caseId}/${crypto.randomUUID()}.${EXT[file.mime]}`;
  await getStorage().put(key, file.buffer, file.mime);

  // One Document per (case, type); a new upload becomes a new version. Approved documents are replaced by a new version too,
  // which sends them back through review (the old version stays in the history). OTHER files (e.g. sent in the chat) are each their own document.
  const existing = type === "OTHER" ? null : await db.document.findFirst({ where: { caseId, type, deletedAt: null }, orderBy: { createdAt: "asc" } });
  const result = await db.$transaction(async (tx) => {
    const doc = existing ?? (await tx.document.create({ data: { caseId, type, status: "AI_CHECKING" } }));
    const version = await tx.documentVersion.create({
      data: { documentId: doc.id, storageKey: key, fileName: file.name, mimeType: file.mime, sizeBytes: file.buffer.length, sha256, uploadedById: actor.id },
    });
    await tx.document.update({ where: { id: doc.id }, data: { currentVersionId: version.id, status: "AI_CHECKING", reviewNote: null } });
    // Mark the matching checklist item(s) as "in review".
    const itemWhere: Prisma.ChecklistItemWhereInput = args.itemId
      ? { id: args.itemId, caseId }
      : { caseId, requiredDocumentType: type, ...OPEN_ITEM, status: { notIn: ["NOT_APPLICABLE", "DONE"] } };
    await tx.checklistItem.updateMany({ where: itemWhere, data: { status: "IN_REVIEW", note: null } });
    return { documentId: doc.id, versionId: version.id };
  });

  const c = await db.case.findUnique({ where: { id: caseId }, select: { track: true } });
  await trackEvent("document_uploaded", { userId: actor.id, caseId, track: c?.track, props: { type } });
  await audit(actor, "document.upload", "Document", result.documentId, { type, versionId: result.versionId });
  return result;
}

// ───────────────────────────── AI check ─────────────────────────────

function overall(findings: Finding[]): CheckResult {
  if (findings.some((f) => f.severity === "FAIL")) return "FAIL";
  if (findings.some((f) => f.severity === "WARN")) return "WARN";
  return "PASS";
}

/** Deterministic checks across documents and the profile. Exported for unit tests. */
export function crossChecks(input: {
  type: DocumentType;
  extracted: DocCheckOutput;
  referenceName: string | null;
  referenceNameSource: "profile" | "passport" | null;
  profileDob: Date | null;
  semesterEndsOn: Date;
}): Finding[] {
  const { type, extracted: x } = input;
  const out: Finding[] = [];
  if (!x.readable) out.push({ code: "UNREADABLE", severity: "FAIL", message: "The file is hard to read. Please upload a sharper scan or photo of the whole page." });
  if (!x.matchesExpectedType) {
    out.push({ code: "WRONG_TYPE", severity: "FAIL", params: { detected: x.detectedType }, message: `This looks like a different document (${x.detectedType}). Please check you picked the right type.` });
  }
  const name = x.fullNameLatin || x.fullNameNative;
  if (name && input.referenceName && !NO_NAME_CHECK.includes(type) && type !== "PASSPORT") {
    const cmp = compareNames(input.referenceName, name);
    if (cmp === "DIFFERENT") {
      out.push({
        code: "NAME_MISMATCH",
        severity: "FAIL",
        field: "fullName",
        params: { name, reference: input.referenceName },
        message: `The name on this document (${name}) is different from your passport name (${input.referenceName}). You may need a name-change certificate.`,
      });
    } else if (cmp === "VARIANT") {
      out.push({
        code: "TRANSLITERATION_VARIANT",
        severity: "WARN",
        field: "fullName",
        params: { name, reference: input.referenceName },
        message: `The name is spelled differently (${name} vs. ${input.referenceName}). This is often fine; your agent will check.`,
      });
    }
  }
  if (x.dateOfBirth && input.profileDob) {
    const dob = input.profileDob.toISOString().slice(0, 10);
    if (x.dateOfBirth !== dob) {
      out.push({ code: "DATE_MISMATCH", severity: "FAIL", field: "dateOfBirth", params: { found: x.dateOfBirth, expected: dob }, message: `The date of birth on this document (${x.dateOfBirth}) does not match your profile (${dob}).` });
    }
  }
  if (type === "PASSPORT" && x.expiryDate) {
    const expiry = new Date(x.expiryDate + "T00:00:00Z");
    if (!Number.isNaN(expiry.getTime()) && expiry < input.semesterEndsOn) {
      out.push({
        code: "PASSPORT_EXPIRES",
        severity: "FAIL",
        field: "expiryDate",
        params: { date: x.expiryDate },
        message: `Your passport expires on ${x.expiryDate}, before the end of your first semester. Plan to renew it before applying for a residence permit.`,
      });
    }
  }
  return out;
}

async function referenceNameFor(caseId: string, profileName: string | null | undefined) {
  if (profileName) return { name: profileName, source: "profile" as const };
  const passportCheck = await db.documentCheck.findFirst({
    where: { source: "AI", version: { currentOf: { caseId, type: "PASSPORT", deletedAt: null } } },
    orderBy: { createdAt: "desc" },
  });
  const x = passportCheck?.extracted as DocCheckOutput | null;
  const name = x?.fullNameLatin || x?.fullNameNative;
  return name ? { name, source: "passport" as const } : { name: null, source: null };
}

/**
 * Runs the AI check for one version, adds the cross-document checks, stores a DocumentCheck (source AI)
 * and an AiStepLog row, and moves the document to AI_FLAGGED or IN_HUMAN_REVIEW. Never throws: failures
 * escalate to a person.
 */
export async function runDocumentCheck(versionId: string) {
  const version = await db.documentVersion.findUnique({
    where: { id: versionId },
    include: { document: { include: { case: { include: { student: { include: { profile: true } } } } } } },
  });
  if (!version) return;
  const doc = version.document;
  const c = doc.case;
  const provider = getAIProvider();
  const meta: Record<string, unknown> = { documentId: doc.id, versionId, type: doc.type };
  let extracted: DocCheckOutput | null = null;
  let usage = { inputTokens: 0, outputTokens: 0 };
  let latencyMs = 0;
  let model = provider.model;
  let escalation: string | null = null;

  try {
    if (provider.external && ID_DOCUMENTS.includes(doc.type)) {
      // Eva decided 2026-12-01: passports and ID cards are never sent to an external AI (D-020).
      throw new AIUnavailableError("Identity documents are reviewed by a person only", "not_allowed");
    }
    // Same file already checked (e.g. re-upload): reuse the result, no new AI call.
    const cached = await db.documentCheck.findFirst({
      where: { source: "AI", extracted: { not: undefined }, version: { sha256: version.sha256, id: { not: versionId }, document: { type: doc.type } } },
      orderBy: { createdAt: "desc" },
    });
    if (cached?.extracted) {
      extracted = cached.extracted as DocCheckOutput;
      meta.cachedFrom = cached.documentVersionId;
    } else {
      const data = await getStorage().get(version.storageKey);
      const res = await provider.documentCheck({ expectedType: doc.type, file: { data, mimeType: version.mimeType, fileName: version.fileName }, locale: c.student.locale });
      extracted = res.data;
      usage = res.usage;
      latencyMs = res.latencyMs;
      model = res.model;
    }
  } catch (err) {
    escalation = err instanceof AIUnavailableError ? err.reason : "api_error";
    meta.error = err instanceof Error ? err.message.slice(0, 300) : String(err);
    if (!(err instanceof AIUnavailableError)) console.error("[doc-check] failed", err);
  }

  let findings: Finding[];
  if (extracted) {
    const ref = await referenceNameFor(c.id, c.student.profile?.passportName);
    findings = [
      ...extracted.findings,
      ...crossChecks({
        type: doc.type,
        extracted,
        referenceName: ref.name,
        referenceNameSource: ref.source,
        profileDob: c.student.profile?.dateOfBirth ?? null,
        semesterEndsOn: semesterEnd(c.targetSemester),
      }),
    ];
    const threshold = Number((await db.configValue.findUnique({ where: { key: "ai.autonomousConfidenceThreshold" } }))?.value ?? 0.8);
    if (extracted.confidence < threshold && !findings.some((f) => f.severity !== "INFO")) {
      findings.push({ code: "LOW_CONFIDENCE", severity: "INFO", message: "The automatic check was not fully sure. A person will look at it." });
    }
  } else {
    const message =
      escalation === "not_allowed"
        ? "For your privacy, identity documents are checked by a person only."
        : escalation === "unsupported_format"
          ? "The automatic check cannot read this file format. A person will check it."
          : "The automatic check is not available right now. A person will check it.";
    findings = [{ code: escalation === "not_allowed" ? "PERSON_ONLY" : "AI_UNAVAILABLE", severity: "INFO", message }];
  }

  const result = overall(findings);
  const status: DocumentStatus = result === "PASS" ? "IN_HUMAN_REVIEW" : "AI_FLAGGED";

  await db.$transaction([
    db.documentCheck.create({
      data: {
        documentVersionId: versionId,
        source: "AI",
        result,
        findings: findings as Prisma.InputJsonValue,
        extracted: (extracted ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    }),
    // Only move forward if this is still the current version (a newer upload wins).
    db.document.updateMany({ where: { id: doc.id, currentVersionId: versionId }, data: { status } }),
    db.aiStepLog.create({
      data: {
        caseId: c.id,
        step: "DOC_CHECK",
        provider: provider.name,
        model,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        latencyMs,
        outcome: escalation ? "ESCALATED" : null,
        meta: { ...meta, result, codes: findings.map((f) => f.code) } as Prisma.InputJsonValue,
      },
    }),
  ]);

  if (findings.some((f) => f.code === "NAME_MISMATCH")) {
    await applyRulesToCase(c.id, { reason: "document-check:NAME_MISMATCH" });
  }
  return { result, status, findings };
}

// ───────────────────────────── Human review ─────────────────────────────

/** Return reasons = the comment templates in the review panel, plus "other" for free text. */
export const RETURN_REASONS = ["blurry", "missingPages", "apostille", "translation", "nameMismatch", "wrongDocument", "other"] as const;
export type ReturnReason = (typeof RETURN_REASONS)[number];

export async function reviewDocument(args: {
  documentId: string;
  decision: "APPROVE" | "RETURN";
  note: string | null;
  actor: Actor;
  humanSeconds?: number;
  reasons?: ReturnReason[];
}) {
  const { documentId, decision, note, actor } = args;
  const doc = await db.document.findUniqueOrThrow({
    where: { id: documentId },
    include: { currentVersion: { include: { checks: { where: { source: "AI" }, orderBy: { createdAt: "desc" }, take: 1 } } } },
  });
  if (!doc.currentVersion) throw new Error("No version to review");
  const versionId = doc.currentVersion.id;
  const aiCheck = doc.currentVersion.checks[0];
  const approve = decision === "APPROVE";
  const reasons: ReturnReason[] = approve ? [] : args.reasons?.length ? [...new Set(args.reasons)] : ["other"];

  await db.$transaction([
    db.documentCheck.create({
      data: {
        documentVersionId: versionId,
        source: "HUMAN",
        result: approve ? "PASS" : "FAIL",
        findings: (note ? [{ code: approve ? "APPROVED_NOTE" : "RETURNED", severity: approve ? "INFO" : "FAIL", message: note, ...(approve ? {} : { reasons }) }] : []) as Prisma.InputJsonValue,
        reviewerId: actor.id,
      },
    }),
    db.document.update({ where: { id: documentId }, data: { status: approve ? "APPROVED" : "RETURNED", reviewNote: note } }),
    db.checklistItem.updateMany({
      where: { caseId: doc.caseId, requiredDocumentType: doc.type, ...OPEN_ITEM },
      data: approve ? { status: "DONE", note: null } : { status: "BLOCKED", note },
    }),
  ]);

  // How did the AI's verdict compare with the person's?
  const log = await db.aiStepLog.findFirst({
    where: { step: "DOC_CHECK", caseId: doc.caseId, meta: { path: ["versionId"], equals: versionId } },
    orderBy: { createdAt: "desc" },
  });
  if (log && log.outcome !== "ESCALATED") {
    const aiSaidOk = aiCheck?.result === "PASS";
    const outcome: AiOutcome = aiSaidOk === approve ? "ACCEPTED_AS_IS" : "REJECTED";
    await db.aiStepLog.update({ where: { id: log.id }, data: { outcome, humanSeconds: args.humanSeconds ?? null } });
  } else if (log) {
    await db.aiStepLog.update({ where: { id: log.id }, data: { humanSeconds: args.humanSeconds ?? null } });
  }
  if (args.humanSeconds) {
    await db.humanStepLog.create({ data: { caseId: doc.caseId, actorId: actor.id, action: approve ? "document.approve" : "document.return", humanSeconds: args.humanSeconds, aiStepLogId: log?.id ?? null } });
  }

  const c = await db.case.findUniqueOrThrow({ where: { id: doc.caseId }, select: { studentId: true, track: true } });
  await audit(actor, approve ? "document.approve" : "document.return", "Document", documentId, { versionId, note });
  await trackEvent(approve ? "document_approved" : "document_returned", { userId: c.studentId, caseId: doc.caseId, track: c.track, props: approve ? { type: doc.type } : { type: doc.type, reasons } });
  await notify(
    c.studentId,
    approve ? "DOC_APPROVED" : "DOC_RETURNED",
    { key: approve ? "docApproved" : "docReturned", params: { doc: doc.currentVersion.fileName } },
    `/app/documents/${documentId}`,
  );
  return { ok: true as const };
}
