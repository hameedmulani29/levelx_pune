/**
 * Bounded in-memory sliding-window rate limiter.
 *
 * LIMITATION: This limiter is process-local (single-instance deployment only).
 * If Zuno is scaled to multiple instances/workers, each instance maintains its
 * own counters. Move to a shared store (e.g., Redis/Upstash) for distributed limits.
 */

export const DEFAULT_MAX_BUCKETS = 5_000;
const CLEANUP_INTERVAL_MS = 60_000;

interface BucketEntry {
  timestamps: number[];
  windowMs: number;
  lastSeen: number;
}

const buckets = new Map<string, BucketEntry>();
let lastCleanupAt = 0;

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
  remaining: number;
}

/** Remove all expired entries from the in-memory store. */
export function pruneExpiredRateLimits(now = Date.now()): number {
  let removed = 0;
  for (const [key, entry] of buckets.entries()) {
    const cutoff = now - entry.windowMs;
    const active = entry.timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      buckets.delete(key);
      removed++;
    } else if (active.length !== entry.timestamps.length) {
      entry.timestamps = active;
    }
  }
  lastCleanupAt = now;
  return removed;
}

/** Evict oldest entries until the map fits strictly within `maxBuckets`. */
function enforceMaxBuckets(maxBuckets: number) {
  while (buckets.size >= maxBuckets) {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;
    for (const [key, entry] of buckets.entries()) {
      if (entry.lastSeen < oldestTime) {
        oldestTime = entry.lastSeen;
        oldestKey = key;
      }
    }
    if (oldestKey === null) break;
    buckets.delete(oldestKey);
  }
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  opts: { now?: number; maxBuckets?: number } = {},
): RateLimitResult {
  const now = opts.now ?? Date.now();
  const maxBuckets = opts.maxBuckets ?? DEFAULT_MAX_BUCKETS;

  if (now - lastCleanupAt >= CLEANUP_INTERVAL_MS || buckets.size > maxBuckets) {
    pruneExpiredRateLimits(now);
  }

  const cutoff = now - windowMs;
  const existing = buckets.get(key);
  const active = existing ? existing.timestamps.filter((ts) => ts > cutoff) : [];

  if (active.length >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((active[0] + windowMs - now) / 1000));
    buckets.set(key, { timestamps: active, windowMs, lastSeen: now });
    return { allowed: false, retryAfterSec, remaining: 0 };
  }

  if (!existing && buckets.size >= maxBuckets) {
    enforceMaxBuckets(maxBuckets);
  }

  active.push(now);
  buckets.set(key, { timestamps: active, windowMs, lastSeen: now });
  return {
    allowed: true,
    retryAfterSec: 0,
    remaining: Math.max(0, maxRequests - active.length),
  };
}

/** Best-effort client IP extraction for rate-limit keys (length-capped; proxy must strip spoofed headers in prod). */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return (req.headers.get("x-real-ip")?.trim() || "local").slice(0, 64);
}

/** Inspection helper for tests and diagnostics. */
export function getRateLimitBucketCount(): number {
  return buckets.size;
}

/** Reset helper for isolated tests. */
export function resetRateLimiter() {
  buckets.clear();
  lastCleanupAt = 0;
}
