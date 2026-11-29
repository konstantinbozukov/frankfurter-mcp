import { DEFAULT_RATE_LIMIT_PER_MINUTE } from "./constants.js";
import type { Env } from "./types.js";

interface Bucket {
  count: number;
  windowStartMs: number;
}

const buckets = new Map<string, Bucket>();

export function resolveLimitPerMinute(env: Env): number {
  const raw = env.RATE_LIMIT_PER_MINUTE;
  if (raw === undefined || raw === "") {
    return DEFAULT_RATE_LIMIT_PER_MINUTE;
  }
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) {
    return DEFAULT_RATE_LIMIT_PER_MINUTE;
  }
  return n;
}

/** Per-isolate sliding window (suitable for showcase Workers without KV). */
export function checkRateLimit(
  clientKey: string,
  limitPerMinute: number,
): { ok: true } | { ok: false; message: string } {
  const now = Date.now();
  const windowMs = 60_000;
  let bucket = buckets.get(clientKey);
  if (!bucket || now - bucket.windowStartMs >= windowMs) {
    bucket = { count: 0, windowStartMs: now };
    buckets.set(clientKey, bucket);
  }
  bucket.count += 1;
  if (bucket.count > limitPerMinute) {
    return {
      ok: false,
      message: `Rate limit exceeded: at most ${limitPerMinute} requests per minute per client IP. Try again shortly.`,
    };
  }
  return { ok: true };
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}

export function clientIpFromRequest(request: Request): string {
  return (
    request.headers.get("CF-Connecting-IP") ??
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ??
    "unknown"
  );
}