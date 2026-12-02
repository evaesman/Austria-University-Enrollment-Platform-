"use server";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOrSetAnonId, readAnonId } from "@/lib/anon";
import { rateLimit } from "@/lib/rate-limit";
import { trackEvent } from "@/server/analytics/track";

/**
 * Cookie consent (D-055). Essential cookies only by default. Analytics (page views tied to an
 * anonymous id) only after an explicit opt-in, and only while the `analytics.cookies` flag is on.
 * The choice lives in a first-party `consent` cookie for 6 months.
 */
const CONSENT_COOKIE = "consent";
const SIX_MONTHS = 182 * 86_400;

async function analyticsFlag() {
  return !!(await db.featureFlag.findUnique({ where: { key: "analytics.cookies" } }))?.enabled;
}

/** Should the banner be shown? (No choice yet and analytics cookies are in use.) */
export async function consentStatusAction(): Promise<{ ask: boolean; choice: string | null }> {
  const choice = (await cookies()).get(CONSENT_COOKIE)?.value ?? null;
  return { ask: !choice && (await analyticsFlag()), choice };
}

export async function setConsentAction(choice: "essential" | "analytics") {
  const c = z.enum(["essential", "analytics"]).parse(choice);
  const jar = await cookies();
  jar.set(CONSENT_COOKIE, c, { sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SIX_MONTHS });
  if (c === "analytics") await getOrSetAnonId();
  return { ok: true };
}

/** page_view: public pages only, anonymous, only with consent. No query strings (they can hold ids). */
export async function trackPageViewAction(path: string) {
  if ((await cookies()).get(CONSENT_COOKIE)?.value !== "analytics") return;
  if (!(await analyticsFlag())) return;
  const p = z.string().max(200).regex(/^\/[^?#]*$/).safeParse(path);
  if (!p.success || /^\/(app|office)(\/|$)/.test(p.data)) return;
  const anonId = await readAnonId();
  if (!rateLimit(`pv:${anonId ?? "none"}`, 60, 60_000).ok) return;
  await trackEvent("page_view", { anonId, path: p.data.replace(/\/[a-z0-9]{20,}(?=\/|$)/g, "/:id") });
}
