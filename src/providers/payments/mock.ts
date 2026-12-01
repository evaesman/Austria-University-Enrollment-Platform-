import { randomBytes } from "node:crypto";
import type { CheckoutInput, PaymentProvider } from "./types";

/**
 * Local fallback when no Stripe key is set: "checkout" is an instant success route
 * (`/api/payments/mock/complete`) that runs the same internal handler as the Stripe webhook.
 */
export class MockPaymentProvider implements PaymentProvider {
  name = "mock" as const;
  async createCheckout(input: CheckoutInput) {
    const sessionId = `mock_${randomBytes(12).toString("hex")}`;
    const next = encodeURIComponent(input.successUrl.replace("{SESSION_ID}", sessionId));
    return { sessionId, url: `${new URL(input.successUrl).origin}/api/payments/mock/complete?session=${sessionId}&next=${next}` };
  }
  async parseWebhook(): Promise<null> {
    return null; // the mock has no webhooks
  }
  async refund() {
    return { refundId: null };
  }
}
