/**
 * Simple in-memory token-bucket rate limiter, per IP, per bucket.
 * (In a multi-instance production deployment, back this with Redis.)
 */

interface Bucket {
  tokens: number;
  last: number;
}

const buckets = new Map<string, Bucket>();

export interface RateOptions {
  key: string;
  limit: number;
  windowMs: number;
}

export function rateLimit({ key, limit, windowMs }: RateOptions): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b) {
    b = { tokens: limit, last: now };
    buckets.set(key, b);
  }
  const elapsed = now - b.last;
  b.tokens = Math.min(limit, b.tokens + (elapsed / windowMs) * limit);
  b.last = now;
  if (b.tokens < 1) {
    return { ok: false, retryAfter: Math.ceil(((1 - b.tokens) * windowMs) / limit / 1000) };
  }
  b.tokens -= 1;
  return { ok: true, retryAfter: 0 };
}

// periodic GC of stale buckets
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) {
    if (now - b.last > 30 * 60_000) buckets.delete(k);
  }
}, 10 * 60_000).unref?.();

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "local";
}
