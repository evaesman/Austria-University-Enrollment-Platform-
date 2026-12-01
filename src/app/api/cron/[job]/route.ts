import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { isJob, JOBS } from "@/server/jobs";

export const dynamic = "force-dynamic";

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = req.headers.get("authorization") ?? "";
  const given = Buffer.from(header.replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(secret);
  return given.length === want.length && timingSafeEqual(given, want);
}

async function run(req: Request, { params }: { params: Promise<{ job: string }> }) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { job } = await params;
  if (!isJob(job)) return NextResponse.json({ error: "unknown job" }, { status: 404 });
  const started = Date.now();
  try {
    const result = await JOBS[job]();
    return NextResponse.json({ job, ok: true, ms: Date.now() - started, result });
  } catch (e) {
    console.error(`[cron] ${job} failed`, e);
    return NextResponse.json({ job, ok: false }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
