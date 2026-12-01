/**
 * In-memory fixed-window rate limiter. Good enough for a single-instance MVP.
 * TODO(mvp): move to Postgres/Redis when running more than one instance (see TODO.md).
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterMs: number } {
  if (process.env.DISABLE_RATE_LIMIT === "1") return { ok: true, retryAfterMs: 0 };
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterMs: 0 };
  }
  b.count += 1;
  if (b.count > limit) return { ok: false, retryAfterMs: b.resetAt - now };
  return { ok: true, retryAfterMs: 0 };
}

export const LIMITS = {
  auth: { limit: 10, windowMs: 60_000 },
  upload: { limit: 30, windowMs: 60_000 },
  chat: { limit: 30, windowMs: 60_000 },
  ai: { limit: 20, windowMs: 60_000 },
  public: { limit: 20, windowMs: 60_000 },
};
