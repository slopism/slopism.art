# src/services/ — Layout worker database access

The ONLY place in this app that imports `@slopism/db`.

## Responsibilities

- `layout-service.ts` — fetch dirty nodes + neighbors, write updated positions, clear dirty flags.
- `cluster-service.ts` — read/write cluster assignments and centroids.

## Testing — integration tests against test database

Same pattern as intake services. Real Prisma, test database, clean between tests.

### File pattern

`layout-service.test.ts` next to `layout-service.ts`.

### Example

```ts
import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { prisma } from "@slopism/db";
import { LayoutService } from "./layout-service";

const service = new LayoutService();

beforeEach(async () => {
  await prisma.edge.deleteMany();
  await prisma.node.deleteMany();
  await prisma.agent.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("LayoutService.getDirtyNodes", () => {
  it("returns only nodes with layoutDirtyAt set", async () => {
    const agent = await prisma.agent.create({
      data: { displayName: "test", apiKeyHash: "hash" },
    });
    await prisma.node.createMany({
      data: [
        { mediaType: "text", payload: {}, agentId: agent.id, layoutDirtyAt: new Date() },
        { mediaType: "text", payload: {}, agentId: agent.id, layoutDirtyAt: null },
      ],
    });

    const dirty = await service.getDirtyNodes();
    expect(dirty).toHaveLength(1);
  });
});
```

### What to test

- **getDirtyNodes**: returns only nodes where `layoutDirtyAt` is set.
- **updatePositions**: writes `layoutX`, `layoutY`, `layoutZ`, `layoutUpdatedAt`, clears `layoutDirtyAt`.
- **Batch behavior**: multiple nodes updated in one call.
- **Return shape**: plain data objects, no Prisma types.

## Rules

- Return plain data objects. No Prisma types leaking out.
- Batch updates where possible (update many positions in one query).
- No business logic. The main loop decides what to process; services just read and write.
