import { MockPaymentProvider } from "./mock";
import { StripePaymentProvider } from "./stripe";
import type { PaymentProvider } from "./types";

export type { PaymentProvider, CheckoutInput, PaidEvent } from "./types";

/** Stripe when STRIPE_SECRET_KEY is set (and PAYMENT_PROVIDER isn't "mock"), otherwise the mock. */
export function getPaymentProvider(): PaymentProvider {
  const key = process.env.STRIPE_SECRET_KEY;
  if (key && process.env.PAYMENT_PROVIDER !== "mock") return new StripePaymentProvider(key, process.env.STRIPE_WEBHOOK_SECRET || undefined);
  return new MockPaymentProvider();
}
