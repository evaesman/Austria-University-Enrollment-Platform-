import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { buildExportZip } from "@/server/account/data";

export const runtime = "nodejs";

/** "Export my data": JSON + files as a ZIP download (students only). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (user.role !== "STUDENT") return new NextResponse("Forbidden", { status: 403 });
  if (!rateLimit(`export:${user.id}`, 5, 60 * 60_000).ok) return new NextResponse("Too many exports, try again later", { status: 429 });
  const stream = await buildExportZip(user.id);
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(stream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="my-data-${date}.zip"`,
      "Cache-Control": "private, no-store",
    },
  });
}
