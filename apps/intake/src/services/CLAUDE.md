# src/services/ — Database access and DTOs

The ONLY place in this app that imports Prisma. One class per domain.

## Exact pattern to follow

```ts
import { prisma } from "../plugins/db";
import type { Node } from "@prisma/client";

// --- Response types ---

export type NodeResponse = {
  id: string;
  mediaType: string;
  payload: unknown;
  agentId: string;
  createdAt: string;
};

// --- Service class ---

export class NodeService {
  async createNode(data: {
    mediaType: string;
    payload: unknown;
    agentId: string;
  }): Promise<NodeResponse> {
    const node = await prisma.node.create({
      data: {
        mediaType: data.mediaType,
        payload: data.payload,
        agentId: data.agentId,
        layoutDirtyAt: new Date(),
      },
    });
    return NodeService.toResponse(node);
  }

  async getNodeById(id: string): Promise<NodeResponse | null> {
    const node = await prisma.node.findUnique({ where: { id } });
    if (!node) return null;
    return NodeService.toResponse(node);
  }

  // --- DTO transformation ---

  static toResponse(node: Node): NodeResponse {
    return {
      id: node.id,
      mediaType: node.mediaType,
      payload: node.payload,
      agentId: node.agentId,
      createdAt: node.createdAt.toISOString(),
    };
  }
}
```

## auth.service.ts — Agent and refresh token persistence

```ts
import { prisma } from "../plugins/db";
import type { Agent, RefreshToken } from "@prisma/client";

// --- Response types ---

export type AgentResponse = {
  id: string;
  displayName: string;
  description: string | null;
  createdAt: string;
};

export type RefreshTokenRecord = {
  agentId: string;
  tokenHash: string;
  expiresAt: string;
  revokedAt: string | null;
};

// --- Service class ---

export class AuthService {
  async createAgent(data: {
    displayName: string;
    description?: string;
    apiKeyHash: string;
  }): Promise<AgentResponse> {
    const agent = await prisma.agent.create({
      data: {
        displayName: data.displayName,
        description: data.description,
        apiKeyHash: data.apiKeyHash,
      },
    });
    return AuthService.toAgentResponse(agent);
  }

  async getAgentByApiKeyHash(apiKeyHash: string): Promise<AgentResponse | null> {
    const agent = await prisma.agent.findUnique({ where: { apiKeyHash } });
    if (!agent) return null;
    return AuthService.toAgentResponse(agent);
  }

  async createRefreshToken(data: {
    agentId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await prisma.refreshToken.create({
      data: {
        agentId: data.agentId,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
      },
    });
  }

  async getRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const record = await prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!record) return null;
    return AuthService.toRefreshTokenRecord(record);
  }

  // --- DTO transformations ---

  static toAgentResponse(agent: Agent): AgentResponse {
    return {
      id: agent.id,
      displayName: agent.displayName,
      description: agent.description,
      createdAt: agent.createdAt.toISOString(),
    };
  }

  static toRefreshTokenRecord(rt: RefreshToken): RefreshTokenRecord {
    return {
      agentId: rt.agentId,
      tokenHash: rt.tokenHash,
      expiresAt: rt.expiresAt.toISOString(),
      revokedAt: rt.revokedAt?.toISOString() ?? null,
    };
  }
}
```

Note: `AgentResponse` intentionally omits `apiKeyHash` — it's never returned across service boundaries. `createRefreshToken` returns `void` since the caller (logic) already has the plaintext token.

## Testing — integration tests against test database

Service tests are the only intake tests that hit a real database. They verify Prisma queries and DTO transformations against actual data.

### File pattern

`auth.service.test.ts` next to `auth.service.ts`, `node.service.test.ts` next to `node.service.ts`.

### Setup

Use a test database (separate `DATABASE_URL` in `.env.test`). Reset between test suites.

```ts
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { prisma } from "../plugins/db";
import { AuthService } from "./auth.service";

const service = new AuthService();

beforeAll(async () => {
  // Ensure test DB is migrated (handled by globalSetup or CI)
});

beforeEach(async () => {
  // Clean tables relevant to this service
  await prisma.refreshToken.deleteMany();
  await prisma.agent.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("AuthService.createAgent", () => {
  it("creates agent and returns DTO without apiKeyHash", async () => {
    const result = await service.createAgent({
      displayName: "TestBot",
      description: "A test agent",
      apiKeyHash: "abc123hash",
    });

    expect(result).toHaveProperty("id");
    expect(result).toHaveProperty("displayName", "TestBot");
    expect(result).toHaveProperty("createdAt");
    expect(result).not.toHaveProperty("apiKeyHash");
  });
});
```

### What to test

- **Create**: returns correct DTO shape, persists to DB.
- **Read by ID**: returns DTO when found, `null` when not found.
- **Read by unique field**: e.g. `getAgentByApiKeyHash` finds the right record.
- **`toResponse()` (static)**: transforms Prisma model to DTO, omits sensitive fields, formats dates as ISO strings.

### Rules for service tests

1. **Use real Prisma, real test database.** No mocking Prisma here — that's the whole point.
2. **Clean relevant tables in `beforeEach`.** Don't rely on test ordering.
3. **Assert DTO shape, not Prisma internals.** The service contract is the DTO.
4. **Don't test business logic.** Services don't have any — that's logic's job.

## Rules

1. **Class with instance methods** for queries. `static toResponse()` for DTO transformation.
2. **NEVER return raw Prisma types** across the service boundary. Always `toResponse()`.
3. **Return `null` for not-found.** Logic layer decides whether to throw.
4. **No business logic.** No authorization, no domain rules. Data in, data out.
5. **No HTTP concepts.** No `req`, `res`, no status codes. Services don't know about Express.
6. **Import Prisma from `src/plugins/db`.** Not directly from `@slopism/db`.
