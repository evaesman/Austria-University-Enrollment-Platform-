"use server";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { getStudentCase } from "@/server/cases/student-case";
import { recordRefund, requestUpgrade, startCheckout } from "./service";

type Fail = { ok: false; error: string };
function fail(e: unknown): Fail {
  const m = (e as Error).message ?? "";
  if (/Forbidden|Not allowed/.test(m)) return { ok: false, error: "forbidden" };
  if (/Not payable/.test(m)) return { ok: false, error: "notPayable" };
  if (/Not refundable|Bad amount/.test(m)) return { ok: false, error: "badAmount" };
  console.error("[payments]", e);
  return { ok: false, error: "failed" };
}

const locales = z.enum(["ru", "uk", "en", "de"]);

/** Returns the checkout URL; the client navigates there (Stripe Checkout or the mock success route). */
export async function payAction(raw: unknown): Promise<{ ok: true; url: string } | Fail> {
  try {
    const user = await requireUser(["STUDENT"]);
    if (!rateLimit(`pay:${user.id}`, 10, 60_000).ok) return { ok: false, error: "rateLimited" };
    const { paymentId, locale } = z.object({ paymentId: z.string(), locale: locales }).parse(raw);
    return { ok: true, url: await startCheckout(user, paymentId, locale) };
  } catch (e) {
    return fail(e);
  }
}

export async function upgradeAction(raw: unknown): Promise<{ ok: true; url: string } | Fail> {
  try {
    const user = await requireUser(["STUDENT"]);
    const { packageId, locale } = z.object({ packageId: z.string(), locale: locales }).parse(raw);
    const c = await getStudentCase(user.id);
    if (!c) return { ok: false, error: "failed" };
    const { paymentId } = await requestUpgrade(user, c.id, packageId);
    return { ok: true, url: await startCheckout(user, paymentId, locale) };
  } catch (e) {
    return fail(e);
  }
}

export async function refundAction(raw: unknown): Promise<{ ok: true } | Fail> {
  try {
    const user = await requireUser(["SENIOR_AGENT", "ADMIN"]);
    const { paymentId, amountEur, reason } = z.object({ paymentId: z.string(), amountEur: z.number().positive(), reason: z.string().trim().min(3).max(200) }).parse(raw);
    await recordRefund(user, paymentId, Math.round(amountEur * 100), reason);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
