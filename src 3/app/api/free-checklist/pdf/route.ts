import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { buildFreeChecklist } from "@/server/free-checklist/service";
import { renderFreeChecklistPdf } from "@/server/free-checklist/pdf";

/** POST { answers, locale } → the free checklist as a PDF download. Nothing is stored. */
export async function POST(req: Request) {
  if (!rateLimit(`free-checklist-pdf:${await clientIp()}`, 10, 60_000).ok) return NextResponse.json({ error: "rateLimited" }, { status: 429 });
  const body = z.object({ answers: z.unknown(), locale: z.enum(["ru", "uk", "en", "de"]).catch("en") }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  let data;
  try {
    data = await buildFreeChecklist(body.data.answers, body.data.locale);
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const pdf = await renderFreeChecklistPdf(data, body.data.locale);
  return new NextResponse(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="checklist.pdf"', "Cache-Control": "no-store" },
  });
}
