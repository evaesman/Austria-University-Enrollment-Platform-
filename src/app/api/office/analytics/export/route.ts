import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { buildReport, parseRange, reportCsv } from "@/server/analytics/report";

export const dynamic = "force-dynamic";

/** CSV export of the analytics page (admins only, audited). Aggregates only, no personal data. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!can(user, "analytics:read")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const range = parseRange(sp);
  const csv = reportCsv(await buildReport(range));
  await audit(user, "analytics.export", "Analytics", null, { from: range.from.toISOString(), to: range.to.toISOString(), track: range.track ?? null });
  const name = `analytics-${range.from.toISOString().slice(0, 10)}-${range.to.toISOString().slice(0, 10)}${range.track ? `-${range.track}` : ""}.csv`;
  return new NextResponse("﻿" + csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "private, no-store" },
  });
}
