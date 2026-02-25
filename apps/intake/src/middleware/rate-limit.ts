import { redis } from "../plugins/cache";
import { TooManyRequestsError } from "../errors";
import { settings } from "../settings";

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetSeconds: number;
};

/**
 * Sliding window: allows `limit` requests per `windowSeconds` per key.
 * Key convention: `rate:<action>:<identifier>`
 */
export async function rateLimit(
  key: string,
  options?: { limit?: number; windowSeconds?: number }
): Promise<RateLimitResult> {
  const limit = options?.limit ?? 10;
  const windowSeconds = options?.windowSeconds ?? 60;

  if (settings.SEED_MODE) {
    return { allowed: true, remaining: limit, resetSeconds: windowSeconds };
  }

  try {
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, windowSeconds);
    }
    const remaining = Math.max(0, limit - count);
    if (count > limit) {
      const ttl = await redis.ttl(key);
      throw new TooManyRequestsError(ttl > 0 ? ttl : windowSeconds);
    }
    return { allowed: true, remaining, resetSeconds: windowSeconds };
  } catch (err) {
    if (err instanceof TooManyRequestsError) throw err;
    console.warn("rateLimit fallback:", err);
    return { allowed: true, remaining: limit, resetSeconds: windowSeconds };
  }
}

/**
 * One-shot lock: allows 1 request per `windowSeconds` per key.
 * Uses SET NX EX for atomicity. Used for register endpoint.
 */
export async function reserveRateLimit(
  key: string,
  options?: { windowSeconds?: number }
): Promise<{ allowed: boolean; resetSeconds: number }> {
  const windowSeconds = options?.windowSeconds ?? 60;

  if (settings.SEED_MODE) {
    return { allowed: true, resetSeconds: windowSeconds };
  }

  try {
    const result = await redis.set(key, "1", "EX", windowSeconds, "NX");
    if (result !== "OK") {
      const ttl = await redis.ttl(key);
      throw new TooManyRequestsError(ttl > 0 ? ttl : windowSeconds);
    }
    return { allowed: true, resetSeconds: windowSeconds };
  } catch (err) {
    if (err instanceof TooManyRequestsError) throw err;
    console.warn("reserveRateLimit fallback:", err);
    return { allowed: true, resetSeconds: windowSeconds };
  }
}
