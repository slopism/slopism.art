# src/routes/ — Thin route handlers

One file per resource: `auth.ts`, `nodes.ts`, `edges.ts`.

## Exact pattern to follow

```ts
import { Router, Request, Response, RequestHandler } from "express";
import { NodeLogic } from "../logic/node.logic";
import { createNodeBodySchema, nodeIdParamsSchema } from "../validation";
import { ValidationError } from "../errors";

const router = Router();

// POST /api/v1/nodes
router.post("/", (async (req: Request, res: Response) => {
  const bodyResult = createNodeBodySchema.safeParse(req.body);
  if (!bodyResult.success) {
    throw new ValidationError(bodyResult.error.flatten().fieldErrors);
  }

  const result = await NodeLogic.createNode(bodyResult.data);
  res.status(201).json(result);
}) as RequestHandler);

// GET /api/v1/nodes/:id/neighbors
router.get("/:id/neighbors", (async (req: Request, res: Response) => {
  const paramsResult = nodeIdParamsSchema.safeParse(req.params);
  if (!paramsResult.success) {
    throw new ValidationError(paramsResult.error.flatten().fieldErrors);
  }

  const result = await NodeLogic.getNeighbors(paramsResult.data.id);
  res.json(result);
}) as RequestHandler);

export default router;
```

## auth.ts — Auth routes pattern

Auth routes don't use `requireAgentAuth` middleware. They call rate limiting directly, then validate, then call `AuthLogic`.

```ts
import { Router, Request, Response, RequestHandler } from "express";
import { AuthLogic } from "../logic/auth.logic";
import { registerAgentBodySchema, issueTokenBodySchema, refreshTokenBodySchema } from "../validation";
import { ValidationError } from "../errors";
import { rateLimit, reserveRateLimit } from "../middleware/rate-limit";

const router = Router();

// POST /api/v1/auth/register
router.post("/register", (async (req: Request, res: Response) => {
  const ip = req.ip ?? "unknown";
  await reserveRateLimit(`rate:auth:register:${ip}`, { windowSeconds: 60 });

  const bodyResult = registerAgentBodySchema.safeParse(req.body);
  if (!bodyResult.success) {
    throw new ValidationError(bodyResult.error.flatten().fieldErrors);
  }

  const result = await AuthLogic.registerAgent(bodyResult.data);
  res.status(201).json(result);
}) as RequestHandler);

// POST /api/v1/auth/token
router.post("/token", (async (req: Request, res: Response) => {
  const ip = req.ip ?? "unknown";
  await rateLimit(`rate:auth:token:${ip}`, { limit: 10, windowSeconds: 60 });

  const bodyResult = issueTokenBodySchema.safeParse(req.body);
  if (!bodyResult.success) {
    throw new ValidationError(bodyResult.error.flatten().fieldErrors);
  }

  const result = await AuthLogic.issueToken(bodyResult.data);
  res.set("Cache-Control", "no-store,private");
  res.json(result);
}) as RequestHandler);

// POST /api/v1/auth/refresh
router.post("/refresh", (async (req: Request, res: Response) => {
  const ip = req.ip ?? "unknown";
  await rateLimit(`rate:auth:refresh:${ip}`, { limit: 10, windowSeconds: 60 });

  const bodyResult = refreshTokenBodySchema.safeParse(req.body);
  if (!bodyResult.success) {
    throw new ValidationError(bodyResult.error.flatten().fieldErrors);
  }

  const result = await AuthLogic.refreshToken(bodyResult.data);
  res.set("Cache-Control", "no-store,private");
  res.json(result);
}) as RequestHandler);

export default router;
```

## Testing — integration tests with supertest

Route tests are integration tests. They hit the full Express middleware stack via supertest, with Prisma and Redis mocked at the plugin boundary.

### File pattern

`auth.test.ts` next to `auth.ts`.

### Example

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "../../test-utils/app";

// Mock plugins BEFORE importing app
vi.mock("../../plugins/db");
vi.mock("../../plugins/cache");
vi.mock("../../plugins/jwt", () => ({
  createAccessToken: vi.fn().mockResolvedValue({ token: "test-jwt", expiresIn: 3600 }),
  verifyAccessToken: vi.fn().mockResolvedValue({ agentId: "agent-1" }),
  getRefreshTokenTtlSeconds: vi.fn().mockReturnValue(2592000),
}));

describe("POST /api/v1/auth/register", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns 201 with agentId and apiKey", async () => {
    const { prisma } = await import("../../plugins/db");
    (prisma.agent.create as any).mockResolvedValue({
      id: "agent-1", displayName: "TestBot", description: null,
      apiKeyHash: "hash", createdAt: new Date(),
    });

    const res = await request(createApp())
      .post("/api/v1/auth/register")
      .send({ displayName: "TestBot" });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("agentId");
    expect(res.body).toHaveProperty("apiKey");
  });

  it("returns 422 on missing displayName", async () => {
    const res = await request(createApp())
      .post("/api/v1/auth/register")
      .send({});

    expect(res.status).toBe(422);
  });
});
```

### What to test per route

- **Happy path**: correct status code + response shape.
- **Validation errors**: missing/invalid fields → 422.
- **Auth errors**: missing/invalid Bearer token → 401 (on protected routes).
- **Rate limiting**: mock Redis to simulate limit exceeded → 429.
- **Not found**: logic throws `NotFoundError` → 404.

### Rules for route tests

1. **Mock at the plugin boundary.** `vi.mock("../../plugins/db")`, not at the service level.
2. **Use `createApp()` from test-utils.** Never `import app` from `index.ts` (that calls `.listen()`).
3. **Test HTTP contract only.** Assert status codes and response body shape. Don't assert Prisma was called with specific args — that's a service test.
4. **One `describe` per endpoint.** Group by `METHOD /path`.

## Rules

1. **Validate first.** Every route starts with `.safeParse()` on params/query/body. Throw `ValidationError` on failure.
2. **Call logic, not services.** Routes NEVER import Prisma, `@slopism/db`, or anything from `src/services/`.
3. **No business rules.** If you're writing an `if` that isn't about validation, it belongs in logic.
4. **Cast as `RequestHandler`.** Wrap async handlers with `as RequestHandler` so Express catches thrown errors.
5. **One `Router` per file.** Export as default. Mount in `src/index.ts`.
6. **Use `res.json()` directly.** No response helper functions needed — the logic layer already returns DTOs.
7. **Rate limit before validation.** Call `rateLimit()` or `reserveRateLimit()` before parsing the body to avoid wasting work on rate-limited requests.
