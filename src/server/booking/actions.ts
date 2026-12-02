"use server";
import { z } from "zod";
import { ZodError } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { readAnonId } from "@/lib/anon";
import { getCurrentUser } from "@/lib/session";
import { cancelBooking, createGuestBooking, rescheduleBooking } from "./service";

type R = { ok: true; token?: string } | { ok: false; error: "invalid" | "slotTaken" | "rateLimited" | "notFound" | "past" | "unknown" };
const known = ["slotTaken", "notFound", "past"] as const;
const fail = (e: unknown): R => {
  if (e instanceof ZodError) return { ok: false, error: "invalid" };
  const m = (e as Error).message as (typeof known)[number];
  return { ok: false, error: known.includes(m) ? m : "unknown" };
};

export async function bookCallAction(raw: unknown): Promise<R> {
  if (!rateLimit(`book:${await clientIp()}`, 5, 10 * 60_000).ok) return { ok: false, error: "rateLimited" };
  try {
    const user = await getCurrentUser();
    const b = await createGuestBooking(raw, { userId: user?.role === "STUDENT" ? user.id : null, anonId: await readAnonId() });
    return { ok: true, token: b.manageToken };
  } catch (e) {
    return fail(e);
  }
}

export async function cancelBookingAction(token: string): Promise<R> {
  if (!rateLimit(`book-manage:${await clientIp()}`, 20, 10 * 60_000).ok) return { ok: false, error: "rateLimited" };
  try {
    await cancelBooking(z.string().parse(token));
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function rescheduleBookingAction(token: string, slotId: string): Promise<R> {
  if (!rateLimit(`book-manage:${await clientIp()}`, 20, 10 * 60_000).ok) return { ok: false, error: "rateLimited" };
  try {
    await rescheduleBooking(z.string().parse(token), z.string().parse(slotId));
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
