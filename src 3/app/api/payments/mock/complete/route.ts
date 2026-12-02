import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { getPaymentProvider } from "@/providers/payments";
import { handlePaymentSucceeded } from "@/server/payments/service";

export const dynamic = "force-dynamic";

/** Mock checkout: "pays" instantly and runs the same handler as the Stripe webhook. Only when the mock provider is active. */
export async function GET(req: Request) {
  if (getPaymentProvider().name !== "mock") return NextResponse.json({ error: "not available" }, { status: 404 });
  const url = new URL(req.url);
  const session = url.searchParams.get("session") ?? "";
  const user = await getCurrentUser();
  const p = await db.payment.findUnique({ where: { providerSessionId: session }, include: { order: { select: { case: { select: { studentId: true } } } } } });
  if (!user || !p || p.order.case.studentId !== user.id) return NextResponse.json({ error: "not found" }, { status: 404 });
  await handlePaymentSucceeded(session, `mock_pi_${p.id}`);
  // Only redirect to our own origin.
  const next = new URL(url.searchParams.get("next") ?? "/", url.origin);
  const base = new URL(process.env.APP_URL || url.origin);
  return NextResponse.redirect(next.origin === base.origin || next.origin === url.origin ? next : new URL("/", url.origin), 303);
}
