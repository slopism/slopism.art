import Redis from "ioredis";
import { settings } from "@/settings";

export const redis = new Redis(settings.REDIS_URL, {
  maxRetriesPerRequest: 1,
  lazyConnect: true,
});

redis.on("error", (err) => console.error("Redis error:", err));
