import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { DocCheckOutput } from "@/providers/ai/types";
import { MOCK_MARKER } from "@/providers/ai/mock";

/**
 * Builds a clearly-labelled [DEV SAMPLE] PDF for seeds and e2e tests. What a reader would "see" is stored
 * in the Keywords metadata as `doccheck:{json}`, which the MockAIProvider reads. Not used in production paths.
 */
export async function buildSamplePdf(title: string, data: Partial<DocCheckOutput>): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([595, 842]);
  page.drawText("[DEV SAMPLE] not a real document", { x: 50, y: 790, size: 12, font: bold, color: rgb(0.75, 0.1, 0.1) });
  page.drawText(title, { x: 50, y: 740, size: 22, font: bold });
  const lines = [
    data.fullNameLatin && `Name: ${data.fullNameLatin}`,
    data.dateOfBirth && `Date of birth: ${data.dateOfBirth}`,
    data.issueDate && `Issued: ${data.issueDate}`,
    data.expiryDate && `Valid until: ${data.expiryDate}`,
    data.issuingCountry && `Country: ${data.issuingCountry}`,
  ].filter(Boolean) as string[];
  lines.forEach((l, i) => page.drawText(l, { x: 50, y: 690 - i * 24, size: 14, font }));
  pdf.setTitle(`[DEV SAMPLE] ${title}`);
  pdf.setKeywords([MOCK_MARKER + JSON.stringify(data)]);
  return Buffer.from(await pdf.save());
}
