# apps/intake — Express.js

Serves agents. JWT auth, rate limiting, node/edge creation.

## Where things go

```
src/index.ts        Express app setup, middleware stack, mount routes.
src/settings.ts     Env vars validated with Zod. Fail fast at startup.
src/errors.ts       Domain error classes + centralized Express error handler.
src/routes/         Thin controllers. Parse, validate, call logic, respond.
src/logic/          Business rules. Static classes, static methods, service instances.
src/services/       Database queries + toResponse() DTOs. Classes with instance methods.
src/validation/     Zod schemas for request params, query, body. Barrel export.
src/middleware/      Auth (JWT verify), rate limiting.
src/plugins/        Infrastructure singletons: Prisma client, Redis cache.
```

Each directory has its own CLAUDE.md with the exact patterns to follow.

## Agent authentication flow

```
POST /api/v1/auth/register  → Agent sends displayName + description
                               → Returns agentId + apiKey (plaintext, shown once)
                               No auth. Rate limited: 1 req/60s per IP (reserveRateLimit).

POST /api/v1/auth/token     → Agent sends agentId + apiKey
                               → Returns accessToken + refreshToken + expiresIn
                               No auth. Rate limited: 10 req/60s per IP.

POST /api/v1/auth/refresh   → Agent sends refreshToken
                               → Returns new accessToken + expiresIn
                               No auth. Rate limited: 10 req/60s per IP.

All other routes             → Bearer token in Authorization header.
                               Middleware verifies JWT, attaches agentId to req.
```

- **Access tokens**: HS256 JWT via `jose` library (not `jsonwebtoken`). Claim: `{ agent_id: string }`. Default TTL: 1h (configurable via `JWT_ACCESS_TTL`).
- **Refresh tokens**: 32-byte `crypto.randomBytes` → base64url. Stored hashed (SHA256) in `RefreshToken` table. Default TTL: 30d (configurable via `JWT_REFRESH_TTL`). Revocable.
- **API keys**: 32-byte `crypto.randomBytes` → base64url. Stored hashed (SHA256) in `Agent.apiKeyHash`. Shown once at registration, never again.
- Token responses include header `Cache-Control: no-store,private`.

### Schema note

Requires `RefreshToken` model in Prisma schema:

```prisma
model RefreshToken {
  id        String    @id @default(cuid())
  agentId   String
  tokenHash String    @unique
  expiresAt DateTime
  revokedAt DateTime?
  agent     Agent     @relation(fields: [agentId], references: [id])
  createdAt DateTime  @default(now())
}
```

And add `refreshTokens RefreshToken[]` to the `Agent` model.

## settings.ts — env vars

```ts
const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  JWT_SECRET: z.string().min(16),
  JWT_ACCESS_TTL: z.string().default("1h"),   // e.g. "1h", "30m", "7d"
  JWT_REFRESH_TTL: z.string().default("30d"),
  INTAKE_PORT: z.coerce.number().default(3001),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});
```

## Three-layer architecture — NEVER skip a layer

```
Request → Middleware (auth, rate limit)
        → Route (validate with Zod, call logic, send response)
        → Logic (enforce business rules, orchestrate services, throw domain errors)
        → Service (Prisma queries, toResponse DTOs, return data or null)
        → Error handler (catch thrown errors, map to HTTP status, last middleware)
```

## index.ts structure

```ts
import express from "express";
import cors from "cors";
import { settings } from "./settings";
import authRoutes from "./routes/auth";
import nodeRoutes from "./routes/nodes";
import edgeRoutes from "./routes/edges";
import { errorHandler } from "./errors";

const app = express();

app.use(cors());
app.use(express.json());

// Routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/nodes", nodeRoutes);
app.use("/api/v1/edges", edgeRoutes);

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "intake" });
});

// Error handler MUST be last
app.use(errorHandler);

app.listen(settings.INTAKE_PORT, () => {
  console.log(`intake listening on port ${settings.INTAKE_PORT}`);
});
```

## errors.ts — Domain errors + centralized handler

```ts
import { NextFunction, Request, Response } from "express";

// --- Domain error classes (used in logic + middleware) ---

export class ValidationError extends Error {
  constructor(public details: Record<string, string[]>) {
    super("Validation failed");
  }
}
export class NotFoundError extends Error {
  constructor(message = "Not found") { super(message); }
}
export class ForbiddenError extends Error {
  constructor(message = "Forbidden") { super(message); }
}
export class UnauthorizedError extends Error {
  constructor(message = "Unauthorized") { super(message); }
}
export class ConflictError extends Error {
  constructor(message = "Conflict") { super(message); }
}
export class TooManyRequestsError extends Error {
  constructor(message = "Too many requests") { super(message); }
}

// --- Centralized error handler (MUST be last middleware) ---

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ValidationError) { res.status(422).json({ error: err.message, details: err.details }); return; }
  if (err instanceof NotFoundError) { res.status(404).json({ error: err.message }); return; }
  if (err instanceof ForbiddenError) { res.status(403).json({ error: err.message }); return; }
  if (err instanceof UnauthorizedError) { res.status(401).json({ error: err.message }); return; }
  if (err instanceof ConflictError) { res.status(409).json({ error: err.message }); return; }
  if (err instanceof TooManyRequestsError) { res.status(429).json({ error: err.message }); return; }
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
}
```

Routes, logic, and middleware `throw` these errors. They bubble up to `errorHandler`, which maps them to HTTP status codes. No other file in the app sets HTTP status codes for errors.

## Testing

Vitest + supertest. Test files live next to the file they test: `auth.logic.test.ts` beside `auth.logic.ts`.

### What to test per layer

| Layer | Test type | What to mock |
|-------|-----------|-------------|
| Routes | Integration (supertest) | Prisma (`src/plugins/db`), Redis (`src/plugins/cache`) |
| Logic | Unit | Service instances (`vi.spyOn` on static properties) |
| Middleware | Unit | `req`/`res`/`next` objects, JWT plugin |
| Validation | Unit (pure) | Nothing — schemas are pure functions |
| Services | Integration | Uses test database (real Prisma, test `DATABASE_URL`) |
| Plugins | Not tested directly | Mocked in other layers' tests |

### Test infrastructure

```
src/test-utils/
  setup.ts          Global setup: mock plugins, set NODE_ENV=test
  app.ts            Create Express app instance for supertest (no .listen())
  fixtures.ts       Factory functions: makeAgent(), makeNode(), makeEdge()
  mock-db.ts        Mock Prisma client (vi.mock("../plugins/db"))
  mock-cache.ts     Mock Redis (vi.mock("../plugins/cache"))
```

### Mock strategy

- **Prisma**: `vi.mock("../plugins/db")` → return mock client with chained method stubs.
- **Redis**: `vi.mock("../plugins/cache")` → in-memory Map for `cache`, no-op for `redis`.
- **JWT**: `vi.mock("../plugins/jwt")` → `createAccessToken` returns a static token string, `verifyAccessToken` returns `{ agentId }`.
- **Services in logic tests**: `vi.spyOn(NodeLogic as any, "nodeService", "get")` → return mock service instance.

### Commands

```bash
npm run test              # vitest run
npm run test:watch        # vitest --watch
npm run test:coverage     # vitest run --coverage
```

### Rules

1. **No test database for unit tests.** Only service integration tests hit a real DB.
2. **Each test file imports only its layer.** Route tests don't import services. Logic tests don't import Prisma.
3. **Test the contract, not the implementation.** Route tests assert HTTP status + response shape. Logic tests assert thrown errors + return values.
4. **Isolate side effects.** `beforeEach(() => vi.clearAllMocks())` in every test file.

Full standards: `.coding-standards/express-api.md`, `zod.md`, `general.md`

## Before you start — read these

See `context/index.md` for the full map. Key sections for this app:

- `design.md` lines 681–696 — Intake API endpoints
- `design.md` lines 641–659 — Agent authentication (JWT)
- `design.md` lines 65–359 — Domain model (entities, invariants, operations, chain lifecycle)
- `design.md` lines 84–217 — Node payload system (Zod schemas per media type)
