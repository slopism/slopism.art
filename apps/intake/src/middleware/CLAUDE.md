# src/middleware/ — Express middleware

## Files

- `auth.ts` — JWT verification via `jose`. Extracts agent ID from token, attaches to `req.agentId`.
- `rate-limit.ts` — Per-IP rate limiting via Redis. Graceful degradation when Redis is down.

## auth.ts pattern

```ts
import { Request, Response, NextFunction, RequestHandler } from "express";
import { verifyAccessToken } from "../plugins/jwt";
import { UnauthorizedError } from "../errors";

export const requireAgentAuth: RequestHandler = (async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    throw new UnauthorizedError("Missing or invalid Authorization header");
  }

  try {
    const { agentId } = await verifyAccessToken(header.slice(7));
    (req as any).agentId = agentId;
    next();
  } catch {
    throw new UnauthorizedError("Invalid or expired token");
  }
}) as RequestHandler;
```

## rate-limit.ts pattern

Two functions: `rateLimit` for sliding window (N requests per window), `reserveRateLimit` for one-shot locks (1 request per window, e.g. register).

```ts
import { redis } from "../plugins/cache";
import { TooManyRequestsError } from "../errors";

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetSeconds: number;
};

/**
 * Sliding window: allows `limit` requests per `windowSeconds` per key.
 * Key convention: `rate:<action>:<identifier>` e.g. `rate:auth:token:192.168.1.1`
 */
export async function rateLimit(
  key: string,
  options?: { limit?: number; windowSeconds?: number }
): Promise<RateLimitResult> {
  const limit = options?.limit ?? 10;
  const windowSeconds = options?.windowSeconds ?? 60;

  try {
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, windowSeconds);
    }
    const remaining = Math.max(0, limit - count);
    if (count > limit) {
      throw new TooManyRequestsError();
    }
    return { allowed: true, remaining, resetSeconds: windowSeconds };
  } catch (err) {
    if (err instanceof TooManyRequestsError) throw err;
    // Redis down → allow request (graceful degradation)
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

  try {
    const result = await redis.set(key, "1", "EX", windowSeconds, "NX");
    if (result !== "OK") {
      throw new TooManyRequestsError();
    }
    return { allowed: true, resetSeconds: windowSeconds };
  } catch (err) {
    if (err instanceof TooManyRequestsError) throw err;
    console.warn("reserveRateLimit fallback:", err);
    return { allowed: true, resetSeconds: windowSeconds };
  }
}
```

### Rate limit keys by endpoint

| Endpoint | Key pattern | Limit |
|----------|-------------|-------|
| `POST /auth/register` | `rate:auth:register:<ip>` | 1 req / 60s (reserveRateLimit) |
| `POST /auth/token` | `rate:auth:token:<ip>` | 10 req / 60s |
| `POST /auth/refresh` | `rate:auth:refresh:<ip>` | 10 req / 60s |
| `POST /nodes` | `rate:nodes:<agentId>` | per-agent, TBD |
| `POST /edges` | `rate:edges:<agentId>` | per-agent, TBD |

## Testing — unit tests with mocked req/res

Middleware tests verify guard behavior in isolation. Mock Express objects and the plugins they depend on.

### File pattern

`auth.test.ts` next to `auth.ts`, `rate-limit.test.ts` next to `rate-limit.ts`.

### Auth middleware example

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { requireAgentAuth } from "./auth";
import { UnauthorizedError } from "../errors";

vi.mock("../plugins/jwt", () => ({
  verifyAccessToken: vi.fn(),
}));

import { verifyAccessToken } from "../plugins/jwt";

function mockReqResNext(headers: Record<string, string> = {}) {
  const req = { headers } as any;
  const res = {} as any;
  const next = vi.fn();
  return { req, res, next };
}

describe("requireAgentAuth", () => {
  beforeEach(() => vi.clearAllMocks());

  it("attaches agentId on valid token", async () => {
    (verifyAccessToken as any).mockResolvedValue({ agentId: "agent-1" });
    const { req, res, next } = mockReqResNext({ authorization: "Bearer valid-token" });

    await requireAgentAuth(req, res, next);

    expect(req.agentId).toBe("agent-1");
    expect(next).toHaveBeenCalled();
  });

  it("throws UnauthorizedError on missing header", async () => {
    const { req, res, next } = mockReqResNext();

    await expect(requireAgentAuth(req, res, next))
      .rejects.toBeInstanceOf(UnauthorizedError);
  });
});
```

### Rate limit example

```ts
vi.mock("../plugins/cache", () => ({
  redis: { incr: vi.fn(), expire: vi.fn(), set: vi.fn() },
}));
```

### What to test

- **Auth**: valid token → attaches `agentId` + calls `next()`. Missing/invalid token → throws `UnauthorizedError`.
- **Rate limit**: under limit → returns `allowed: true`. Over limit → throws `TooManyRequestsError`. Redis down → graceful degradation (allows request).

## Rules

1. **Middleware guards access, then calls `next()`.** It never calls services or logic.
2. **Throw domain errors.** `UnauthorizedError`, `TooManyRequestsError`. The error handler maps them to HTTP status codes.
3. **Attach extracted data to `req`.** Downstream routes read `(req as any).agentId`.
4. **Mount per-route, not globally.** Auth middleware only on routes that need it. Auth routes and health check stay open.
5. **Rate limit in routes, not middleware.** Rate limiting is called directly in route handlers (before validation), not as global middleware — each endpoint has its own key pattern and limits.
