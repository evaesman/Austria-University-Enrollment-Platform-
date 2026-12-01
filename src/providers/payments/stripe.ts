import Stripe from "stripe";
import type { CheckoutInput, PaidEvent, PaymentProvider } from "./types";

const STRIPE_LOCALES = new Set(["ru", "de", "en"]); // Stripe Checkout has no Ukrainian; it falls back to auto.

/** Stripe Checkout (test mode keys in development). Webhook: `/api/webhooks/stripe`, signature verified. */
export class StripePaymentProvider implements PaymentProvider {
  name = "stripe" as const;
  private stripe: Stripe;
  constructor(
    secretKey: string,
    private webhookSecret: string | undefined,
  ) {
    this.stripe = new Stripe(secretKey);
  }

  async createCheckout(input: CheckoutInput) {
    const session = await this.stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: input.customerEmail,
      client_reference_id: input.paymentId,
      metadata: { paymentId: input.paymentId },
      payment_intent_data: { metadata: { paymentId: input.paymentId } },
      locale: (STRIPE_LOCALES.has(input.locale) ? input.locale : "auto") as Stripe.Checkout.SessionCreateParams.Locale,
      line_items: [{ quantity: 1, price_data: { currency: input.currency.toLowerCase(), unit_amount: input.amountCents, product_data: { name: input.description } } }],
      success_url: input.successUrl.replace("{SESSION_ID}", "{CHECKOUT_SESSION_ID}"),
      cancel_url: input.cancelUrl,
    });
    if (!session.url) throw new Error("Stripe returned no checkout URL");
    return { sessionId: session.id, url: session.url };
  }

  async parseWebhook(rawBody: string, signature: string | null): Promise<PaidEvent | null> {
    if (!this.webhookSecret || !signature) throw new Error("Missing webhook secret or signature");
    const event = this.stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
    if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return null;
    const s = event.data.object as Stripe.Checkout.Session;
    if (s.payment_status !== "paid") return null;
    const pi = typeof s.payment_intent === "string" ? s.payment_intent : (s.payment_intent?.id ?? null);
    return { sessionId: s.id, providerPaymentId: pi };
  }

  async refund(providerPaymentId: string | null, amountCents: number) {
    if (!providerPaymentId) throw new Error("No Stripe payment to refund");
    const r = await this.stripe.refunds.create({ payment_intent: providerPaymentId, amount: amountCents });
    return { refundId: r.id };
  }
}
