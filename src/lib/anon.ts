import crypto from "node:crypto";
import { cookies } from "next/headers";

/**
 * Anonymous visitor id (cookie `anon_id`). Set only when a visitor uses a feature that needs it
 * (saving a quiz result) or after opting in to analytics, so it counts as functional, not tracking.
 * Only callable from server actions and route handlers (they may set cookies).
 */
export async function getOrSetAnonId(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get("anon_id")?.value;
  if (existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing)) return existing;
  const id = crypto.randomBytes(16).toString("base64url");
  jar.set("anon_id", id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 86_400 });
  return id;
}

export async function readAnonId(): Promise<string | null> {
  const v = (await cookies()).get("anon_id")?.value;
  return v && /^[A-Za-z0-9_-]{16,64}$/.test(v) ? v : null;
}
