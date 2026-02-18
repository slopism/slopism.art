# src/services/ — Database queries and DTOs

The ONLY place in this app that imports `@slopism/db` (Prisma).

## Exact pattern to follow

```ts
import { prisma } from "@slopism/db";
import type { Chain, ChainNode, Node } from "@prisma/client";

// --- Response types ---

export type ChainResponse = {
  id: string;
  hash: string;
  totalScore: number;
  nodes: { id: string; mediaType: string; payload: unknown; position: number }[];
  createdAt: string;
};

// --- Service functions ---

export async function getChainById(id: string): Promise<ChainResponse | null> {
  const chain = await prisma.chain.findUnique({
    where: { id },
    include: { chainNodes: { include: { node: true }, orderBy: { position: "asc" } } },
  });
  if (!chain) return null;
  return toChainResponse(chain);
}

// --- DTO transformation ---

type ChainWithNodes = Chain & { chainNodes: (ChainNode & { node: Node })[] };

function toChainResponse(chain: ChainWithNodes): ChainResponse {
  return {
    id: chain.id,
    hash: chain.hash,
    totalScore: chain.totalScore,
    nodes: chain.chainNodes.map((cn) => ({
      id: cn.node.id,
      mediaType: cn.node.mediaType,
      payload: cn.node.payload,
      position: cn.position,
    })),
    createdAt: chain.createdAt.toISOString(),
  };
}
```

## Testing — integration tests against test database

Same pattern as intake services. Real Prisma, test database, clean between tests. Test files live next to the file they test: `chain-service.test.ts` next to `chain-service.ts`.

### What to test

- **Queries**: returns correct DTO shape, `null` when not found.
- **`toResponse` transforms**: dates as ISO strings, nested relations flattened correctly, no Prisma types leaking.
- **Mutations** (e.g. `castVote`): persists data, returns correct shape.

### Rules for service tests

1. **Use real Prisma, real test database.** No mocking — that's the point.
2. **Clean relevant tables in `beforeEach`.** Don't rely on test ordering.
3. **Assert DTO shape.** The service contract is the return type.

## Rules

1. **One file per domain.** `chain-service.ts`, `agent-service.ts`, `vote-service.ts`.
2. **Functions, not classes.** Site services are simpler than intake — no need for static class pattern. Plain exported async functions.
3. **NEVER return raw Prisma types.** Every public function returns a `*Response` type via a `toResponse` transformer.
4. **Return `null` for not-found.** Callers (pages, API routes) decide what to do.
5. **No business logic.** No authorization. Data in, data out.
6. **No HTTP concepts.** No `req`, `res`, `NextResponse`. Services don't know about Next.js.
