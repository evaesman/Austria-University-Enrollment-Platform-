export type CheckoutInput = {
  paymentId: string;
  amountCents: number;
  currency: string;
  description: string;
  customerEmail: string;
  locale: string;
  /** Absolute URLs; `{SESSION_ID}` is replaced with the provider's session id. */
  successUrl: string;
  cancelUrl: string;
};

export type CheckoutSession = { sessionId: string; url: string };

/** A verified "payment succeeded" event from the provider. */
export type PaidEvent = { sessionId: string; providerPaymentId: string | null };

export interface PaymentProvider {
  name: "stripe" | "mock";
  createCheckout(input: CheckoutInput): Promise<CheckoutSession>;
  /** Verifies a webhook and returns the paid event it carries, or null for events we don't act on. Throws on a bad signature. */
  parseWebhook(rawBody: string, signature: string | null): Promise<PaidEvent | null>;
  refund(providerPaymentId: string | null, amountCents: number): Promise<{ refundId: string | null }>;
}
