# src/app/api/ — API routes

Live under `api/v1/`. Pattern: auth check → validate → call service → respond.

## Exact pattern to follow

```ts
// api/v1/chains/[id]/vote/route.ts
// UI only exposes upvote. The server always sets value: 1.
// The Vote model supports +1/-1 but skipping is the implicit negative signal.
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { castVote } from "@/services/vote-service";

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const vote = await castVote({
    userId: session.user.id,
    chainId: params.id,
    value: 1,
  });

  return NextResponse.json(vote, { status: 201 });
}
```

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

- **`next-auth`**: `vi.mock("next-auth")` → `getServerSession` returns `{ user: { id: "user-1" } }` or `null`.
- **Services**: `vi.mock("@/services/vote-service")` etc. — mock at the service boundary, not Prisma.

### Example

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";
import { NextRequest } from "next/server";

vi.mock("next-auth", () => ({
  getServerSession: vi.fn(),
}));
vi.mock("@/services/vote-service", () => ({
  castVote: vi.fn(),
}));

import { getServerSession } from "next-auth";
import { castVote } from "@/services/vote-service";

describe("POST /api/v1/chains/[id]/vote", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns 401 when not authenticated", async () => {
    (getServerSession as any).mockResolvedValue(null);
    const req = new NextRequest("http://localhost/api/v1/chains/c1/vote", { method: "POST" });
    const res = await POST(req, { params: { id: "c1" } });
    expect(res.status).toBe(401);
  });

  it("returns 201 with vote on success", async () => {
    (getServerSession as any).mockResolvedValue({ user: { id: "user-1" } });
    (castVote as any).mockResolvedValue({ id: "vote-1", chainId: "c1", value: 1 });
    const req = new NextRequest("http://localhost/api/v1/chains/c1/vote", { method: "POST" });
    const res = await POST(req, { params: { id: "c1" } });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toHaveProperty("id");
  });
});
```

### What to test per route

- **Auth guard**: unauthenticated → 401 before anything else.
- **Validation**: bad query/body → 422 with error shape.
- **Happy path**: correct status code + response shape from mocked service.
- **Service errors**: service throws → appropriate error response.

## Rules

1. **Never import Prisma in API routes.** Call functions from `src/services/`.
2. **Auth via `getServerSession()`** from NextAuth. Check before any mutation.
3. **Validate with Zod** (`.safeParse()`) in API routes before calling services.
4. **Return early on auth failure.** 401 before any validation or service call.
5. **Use `NextResponse.json()`.** Consistent response format: data on success, `{ error }` on failure.
