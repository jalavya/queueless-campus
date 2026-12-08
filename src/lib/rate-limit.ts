export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  timestamps: number[];
}

const store = new Map<string, BucketEntry>();

const MAX_STORE_SIZE = 5000;

function pruneStore(now: number, windowMs: number) {
  if (store.size < MAX_STORE_SIZE) return;
  for (const [key, entry] of store.entries()) {
    const valid = entry.timestamps.filter((ts) => now - ts < windowMs);
    if (valid.length === 0) {
      store.delete(key);
    } else {
      entry.timestamps = valid;
    }
  }
}

/**
 * Sliding-window rate limiter keyed by user ID / IP / route.
 * Suitable for per-instance Next.js route protection; pair with edge/KV store for multi-region scale.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now()
): RateLimitResult {
  pruneStore(now, windowMs);

  const entry = store.get(key) ?? { timestamps: [] };
  const valid = entry.timestamps.filter((ts) => now - ts < windowMs);

  if (valid.length >= limit) {
    const oldest = valid[0] ?? now;
    const resetAt = oldest + windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
    entry.timestamps = valid;
    store.set(key, entry);
    return {
      allowed: false,
      remaining: 0,
      resetAt,
      retryAfterSeconds,
    };
  }

  valid.push(now);
  entry.timestamps = valid;
  store.set(key, entry);

  return {
    allowed: true,
    remaining: Math.max(0, limit - valid.length),
    resetAt: (valid[0] ?? now) + windowMs,
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitStore() {
  store.clear();
}

export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return headers.get("x-real-ip") ?? "unknown";
}
