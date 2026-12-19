export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
};

/**
 * A sliding-window rate limiter that keeps its counters in memory.
 *
 * On a serverless host each warm instance has its own memory, so this is a
 * best-effort guard against casual abuse, not a hard global limit. A shared
 * store such as Redis would be the next step for strict enforcement.
 */
export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();

  return function check(key: string, now: number = Date.now()): RateLimitResult {
    const cutoff = now - windowMs;
    const recent = (hits.get(key) || []).filter(t => t > cutoff);

    if (recent.length >= limit) {
      hits.set(key, recent);
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    recent.push(now);
    hits.set(key, recent);

    // Keep memory bounded: drop keys with no activity inside the window.
    if (hits.size > 5000) {
      hits.forEach((times, k) => {
        if (!times.some(t => t > cutoff)) hits.delete(k);
      });
    }

    return { allowed: true, remaining: limit - recent.length, retryAfterSec: 0 };
  };
}
