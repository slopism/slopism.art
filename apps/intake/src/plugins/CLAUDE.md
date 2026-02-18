# src/plugins/ — Infrastructure singletons

One file per external dependency. These are imported by services and middleware, never by routes or logic directly.

## db.ts — Prisma client

```ts
import { prisma } from "@slopism/db";
export { prisma };
```

Re-exports the shared singleton from `packages/db`. Services import from here, not from `@slopism/db` directly. This gives us a single place to swap, mock, or wrap the client.

## cache.ts — Redis

```ts
import Redis from "ioredis";
import { settings } from "../settings";

const redis = new Redis(settings.REDIS_URL);

redis.on("error", (err) => console.error("Redis error:", err));

export const cache = {
  async get<T>(key: string): Promise<T | null> {
    const val = await redis.get(key);
    return val ? JSON.parse(val) : null;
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
```

Rate-limit middleware imports `redis` directly — it needs atomic Redis commands (`INCR`, `EXPIRE`, `SET ... NX EX`) that don't go through the JSON cache wrapper.

## jwt.ts — JWT creation and verification

```ts
import { SignJWT, jwtVerify } from "jose";
import { settings } from "../settings";

function getJwtSecret(): Uint8Array {
  return new TextEncoder().encode(settings.JWT_SECRET);
}

function parseDurationSeconds(value: string, fallbackSeconds: number): number {
  const match = value.trim().match(/^(\d+)([smhd])$/i);
  if (!match) return fallbackSeconds;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return fallbackSeconds;
  const unit = match[2].toLowerCase();
  const multiplier = unit === "s" ? 1 : unit === "m" ? 60 : unit === "h" ? 3600 : 86400;
  return amount * multiplier;
}

export async function createAccessToken(agentId: string): Promise<{ token: string; expiresIn: number }> {
  const key = getJwtSecret();
  const ttl = settings.JWT_ACCESS_TTL;
  const token = await new SignJWT({ agent_id: agentId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(ttl)
    .sign(key);
  return { token, expiresIn: parseDurationSeconds(ttl, 3600) };
}

export async function verifyAccessToken(token: string): Promise<{ agentId: string }> {
  const key = getJwtSecret();
  const { payload } = await jwtVerify(token, key);
  const agentId = payload.agent_id;
  if (typeof agentId !== "string" || agentId.length === 0) {
    throw new Error("jwt_invalid");
  }
  return { agentId };
}

export function getRefreshTokenTtlSeconds(): number {
  return parseDurationSeconds(settings.JWT_REFRESH_TTL, 30 * 24 * 60 * 60);
}
```

Uses `jose` (not `jsonwebtoken`). HS256 symmetric. JWT claim is `agent_id` (snake_case in JWT claims). Secret from `settings.JWT_SECRET`.

## Testing

Plugins are **not tested directly** — they're infrastructure singletons. They are mocked in other layers' tests.

### How plugins are mocked

```ts
// In route/logic/middleware tests:
vi.mock("../../plugins/db");       // auto-mock Prisma client
vi.mock("../../plugins/cache");    // auto-mock Redis + cache wrapper
vi.mock("../../plugins/jwt");      // auto-mock token creation/verification
```

The only exception: `jwt.ts` helper functions (`parseDurationSeconds`) can be tested as pure units if they're exported. But keep this minimal — plugin tests should be nearly zero.

## Rules

1. **Singleton per plugin.** One connection, shared across the app.
2. **Services and middleware import from `src/plugins/`.** Not from `@slopism/db`, `ioredis`, or `jose` directly.
3. **No business logic.** Plugins are infrastructure — connect, expose, nothing else.
