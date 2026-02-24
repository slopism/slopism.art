import { redis } from "./redis";

const WINDOW_SECONDS = 3600; // 1 hour
const MAX_VOTES = 60;

/**
 * Redis sliding-window rate limiter.
 * Key convention: `rate:vote:<ip>`
 * Falls back to allowing requests if Redis is unreachable.
 */
export async function checkRateLimit(
  ip: string,
): Promise<{ allowed: boolean; retryAfterMs?: number }> {
  const key = `rate:vote:${ip}`;

  try {
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, WINDOW_SECONDS);
    }

    if (count > MAX_VOTES) {
      const ttl = await redis.ttl(key);
      return {
        allowed: false,
        retryAfterMs: Math.max(ttl, 1) * 1000,
      };
    }

    return { allowed: true };
  } catch (err) {
    console.warn("Rate limit Redis fallback:", err);
    return { allowed: true };
  }
}
