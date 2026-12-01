import type { DocumentType } from "@prisma/client";
import type { DocCheckOutput } from "../../src/providers/ai/types";
import { buildSamplePdf } from "../../src/server/documents/sample-pdf";
import { reviewDocument, runDocumentCheck, storeUpload } from "../../src/server/documents/service";
import type { SeedCtx } from "./seed";

type Sample = { email: string; type: DocumentType; title: string; data: Partial<DocCheckOutput>; approveBy?: "anna" | "max" };

/** [DEV SAMPLE] documents. The seed always uses the mock AI (no API calls, no real documents). */
const SAMPLES: Sample[] = [
  {
    email: "olga.ru.master@demo.local",
    type: "PASSPORT",
    title: "Passport",
    data: { fullNameLatin: "IVANOVA-PETROVA OLGA", dateOfBirth: "1999-09-03", issueDate: "2021-05-10", expiryDate: "2031-05-10", issuingCountry: "RU", documentNumberPresent: true },
    approveBy: "max",
  },
  {
    email: "ivan.ru.bachelor@demo.local",
    type: "PASSPORT",
    title: "Passport",
    data: { fullNameLatin: "PETROV IVAN", dateOfBirth: "2008-04-12", issueDate: "2024-02-01", expiryDate: "2034-02-01", issuingCountry: "RU", documentNumberPresent: true },
  },
  {
    email: "oksana.ua.displaced@demo.local",
    type: "PASSPORT",
    title: "Passport",
    data: { fullNameLatin: "SHEVCHENKO OKSANA", dateOfBirth: "2007-11-20", issueDate: "2023-03-15", expiryDate: "2033-03-15", issuingCountry: "UA", documentNumberPresent: true },
    approveBy: "anna",
  },
  {
    email: "oksana.ua.displaced@demo.local",
    type: "SCHOOL_CERTIFICATE",
    title: "School-leaving certificate",
    // Deliberate name mismatch: the certificate carries a double surname.
    data: { fullNameLatin: "SHEVCHENKO-BONDAR OKSANA", dateOfBirth: "2007-11-20", issueDate: "2025-06-28", issuingCountry: "UA", documentLanguage: "uk", hasApostille: false },
  },
];

export async function seedDocuments(ctx: SeedCtx) {
  process.env.AI_PROVIDER = "mock";
  for (const s of SAMPLES) {
    const student = ctx.students.find((x) => x.email === s.email);
    if (!student) continue;
    const buffer = await buildSamplePdf(s.title, s.data);
    const { documentId, versionId } = await storeUpload({
      caseId: student.caseId,
      type: s.type,
      file: { buffer, name: `${s.type.toLowerCase()}-dev-sample.pdf`, mime: "application/pdf" },
      actor: { id: student.userId, role: "STUDENT" },
    });
    await runDocumentCheck(versionId);
    if (s.approveBy) {
      const agent = ctx.staff[s.approveBy];
      await reviewDocument({ documentId, decision: "APPROVE", note: null, actor: { id: agent.id, role: "AGENT" }, humanSeconds: 45 });
    }
  }
}
