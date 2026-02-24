# src/app/api/ — API routes

Live under `api/v1/`. Pattern: rate limit → validate → verify turnstile → call service → respond.

## Exact pattern to follow

```ts
// api/v1/chains/[id]/vote/route.ts
// UI only exposes upvote. The server always sets value: 1.
// The Vote model supports +1/-1 but skipping is the implicit negative signal.
import { NextResponse } from "next/server";
import { z } from "zod";
import { voteOnChain } from "@/services/chain.service";
import { verifyTurnstile } from "@/lib/turnstile";
import { checkRateLimit } from "@/lib/rate-limit";
import { getOrCreateSessionId } from "@/lib/session";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  // 1. Rate limit by IP
  // 2. Validate body with Zod (.safeParse())
  // 3. Verify Turnstile token (required when TURNSTILE_SECRET_KEY is set)
  // 4. Get anonymous session from cookie
  // 5. Call service
}
```

## Authentication

**No login required.** Voting is anonymous, protected by three layers:

1. **Cloudflare Turnstile** — invisible captcha, proves human. Required when `TURNSTILE_SECRET_KEY` env var is set.
2. **Session cookie** (`slop_sid`) — random UUID, httpOnly. Deduplicates votes per browser (one vote per session per chain).
3. **IP rate limiting** — 60 votes/hour per IP, in-memory sliding window.

## GET route pattern

```ts
// api/v1/graph/sample/route.ts
import { NextRequest, NextResponse } from "next/server";
import { sampleQuerySchema } from "@/validators/graph";
import { sampleChains } from "@/services/chain-service";

export async function GET(req: NextRequest) {
  const searchParams = Object.fromEntries(req.nextUrl.searchParams);
  const result = sampleQuerySchema.safeParse(searchParams);
  if (!result.success) {
    return NextResponse.json({ error: result.error.flatten() }, { status: 422 });
  }

  const chains = await sampleChains(result.data);
  return NextResponse.json(chains);
}
```

## Testing

Vitest. Test files live next to `route.ts`: e.g. `api/v1/chains/[id]/vote/route.test.ts`.

### What to mock

- **Services**: `vi.mock("@/services/chain.service")` — mock at the service boundary, not Prisma.
- **Turnstile**: `vi.mock("@/lib/turnstile")` → `verifyTurnstile` returns `{ success: true }`.
- **Session**: `vi.mock("@/lib/session")` → `getOrCreateSessionId` returns a fixed UUID.
- **Rate limit**: `vi.mock("@/lib/rate-limit")` → `checkRateLimit` returns `{ allowed: true }`.

### What to test per route

- **Rate limiting**: over-limit → 429.
- **Validation**: bad query/body → 400 with error shape.
- **Turnstile**: missing/invalid token when required → 403.
- **Happy path**: correct status code + response shape from mocked service.
- **Service errors**: service throws → appropriate error response.

## Rules

1. **Never import Prisma in API routes.** Call functions from `src/services/`.
2. **No login.** Use anonymous session cookies + Turnstile + rate limiting.
3. **Validate with Zod** (`.safeParse()`) in API routes before calling services.
4. **Use `NextResponse.json()`.** Consistent response format: data on success, `{ error }` on failure.
