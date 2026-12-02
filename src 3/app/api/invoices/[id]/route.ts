import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { audit } from "@/lib/audit";
import { getStorage } from "@/providers/storage";
import { invoiceForViewer, storeInvoicePdf } from "@/server/payments/service";

export const dynamic = "force-dynamic";

/** Invoice PDF for the student or staff with access to the case (staff downloads are audited). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  const inv = await invoiceForViewer(user, id);
  if (!inv) return NextResponse.json({ error: "not found" }, { status: 404 });
  let pdf: Buffer;
  try {
    pdf = inv.pdfKey ? await getStorage().get(inv.pdfKey) : await storeInvoicePdf(inv.id);
  } catch {
    pdf = await storeInvoicePdf(inv.id); // stored file missing: rebuild it
  }
  await audit(user, "invoice.download", "Invoice", inv.id);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="invoice-${inv.number}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
}
