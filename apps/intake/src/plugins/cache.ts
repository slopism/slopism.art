import Redis from "ioredis";
import { settings } from "../settings";

const redis = new Redis(settings.REDIS_URL);

redis.on("error", (err) => console.error("Redis error:", err));

export const cache = {
  async get<T>(key: string): Promise<T | null> {
    const val = await redis.get(key);
    return val ? (JSON.parse(val) as T) : null;
  },
  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const str = JSON.stringify(value);
    if (ttlSeconds) {
      await redis.set(key, str, "EX", ttlSeconds);
    } else {
      await redis.set(key, str);
    }
  },
  async del(key: string): Promise<void> {
    await redis.del(key);
  },
};

// Export raw client for rate limiting (needs INCR, EXPIRE, SET NX)
export { redis };
