import { NextResponse } from "next/server";
import { getPaymentProvider } from "@/providers/payments";
import { handlePaymentSucceeded } from "@/server/payments/service";

export const dynamic = "force-dynamic";

/** Stripe webhook; the signature is verified against STRIPE_WEBHOOK_SECRET before anything happens. */
export async function POST(req: Request) {
  const provider = getPaymentProvider();
  if (provider.name !== "stripe") return NextResponse.json({ error: "stripe not configured" }, { status: 404 });
  const body = await req.text();
  let event;
  try {
    event = await provider.parseWebhook(body, req.headers.get("stripe-signature"));
  } catch {
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }
  if (event) {
    try {
      await handlePaymentSucceeded(event.sessionId, event.providerPaymentId);
    } catch (e) {
      console.error("[stripe] handler failed", e);
      return NextResponse.json({ error: "handler failed" }, { status: 500 }); // Stripe retries
    }
  }
  return NextResponse.json({ received: true });
}
