import { NextResponse } from "next/server";
import { getStorage, verifyToken } from "@/providers/storage";

/** Serves local-storage files for signed, expiring tokens (only used without S3). */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = verifyToken(token);
  if (!data) return new NextResponse("Link expired", { status: 403 });
  const body = await getStorage().get(data.k);
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": data.t,
      "Content-Disposition": `${data.d ? "attachment" : "inline"}; filename="${encodeURIComponent(data.n)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
