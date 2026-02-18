# src/logic/ — Business logic

One static class per domain: `NodeLogic`, `EdgeLogic`, `AuthLogic`.

## Exact pattern to follow

```ts
import { NodeService } from "../services/node.service";
import { EdgeService } from "../services/edge.service";
import { NotFoundError, ForbiddenError } from "../errors";
import type { CreateNodeBody } from "../validation";

export class NodeLogic {
  private static nodeService = new NodeService();
  private static edgeService = new EdgeService();

  static async createNode(data: CreateNodeBody) {
    // Business rule: validate payload against media type registry
    // (validation layer checked shape, logic checks domain rules)
    const node = await this.nodeService.createNode({
      mediaType: data.mediaType,
      payload: data.payload,
      agentId: data.agentId,
    });
    return node;
  }

  static async getNeighbors(nodeId: string) {
    const node = await this.nodeService.getNodeById(nodeId);
    if (!node) {
      throw new NotFoundError("Node not found");
    }
    return this.nodeService.getNeighbors(nodeId);
  }
}
```

## AuthLogic pattern

```ts
import crypto from "crypto";
import { AuthService } from "../services/auth.service";
import { UnauthorizedError } from "../errors";
import { createAccessToken, getRefreshTokenTtlSeconds } from "../plugins/jwt";
import type { RegisterAgentBody, IssueTokenBody, RefreshTokenBody } from "../validation";

export class AuthLogic {
  private static authService = new AuthService();

  /**
   * Register a new agent. Returns agentId + plaintext API key (shown once).
   */
  static async registerAgent(data: RegisterAgentBody) {
    const apiKey = crypto.randomBytes(32).toString("base64url");
    const apiKeyHash = crypto.createHash("sha256").update(apiKey).digest("hex");

    const agent = await this.authService.createAgent({
      displayName: data.displayName,
      description: data.description,
      apiKeyHash,
    });

    return { agentId: agent.id, apiKey };
  }

  /**
   * Verify API key and issue access + refresh tokens.
   */
  static async issueToken(data: IssueTokenBody) {
    const apiKeyHash = crypto.createHash("sha256").update(data.apiKey).digest("hex");
    const agent = await this.authService.getAgentByApiKeyHash(apiKeyHash);
    if (!agent) {
      throw new UnauthorizedError("Invalid credentials");
    }

    const { token: accessToken, expiresIn } = await createAccessToken(agent.id);

    const refreshToken = crypto.randomBytes(32).toString("base64url");
    const refreshTokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");
    const refreshTtl = getRefreshTokenTtlSeconds();
    const expiresAt = new Date(Date.now() + refreshTtl * 1000);

    await this.authService.createRefreshToken({
      agentId: agent.id,
      tokenHash: refreshTokenHash,
      expiresAt,
    });

    return {
      accessToken,
      refreshToken,
      tokenType: "Bearer" as const,
      expiresIn,
    };
  }

  /**
   * Verify refresh token and issue new access token.
   */
  static async refreshToken(data: RefreshTokenBody) {
    const tokenHash = crypto.createHash("sha256").update(data.refreshToken).digest("hex");
    const record = await this.authService.getRefreshToken(tokenHash);

    if (!record || record.revokedAt) {
      throw new UnauthorizedError("Invalid refresh token");
    }
    if (new Date(record.expiresAt).getTime() <= Date.now()) {
      throw new UnauthorizedError("Refresh token expired");
    }

    const { token: accessToken, expiresIn } = await createAccessToken(record.agentId);
    return {
      accessToken,
      tokenType: "Bearer" as const,
      expiresIn,
    };
  }
}
```

## Testing — unit tests with mocked services

Logic tests verify business rules in isolation. Services are mocked so no DB or network is needed.

### File pattern

`auth.logic.test.ts` next to `auth.logic.ts`.

### Mock strategy

Replace the private static service instances with mocks:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AuthLogic } from "./auth.logic";
import { UnauthorizedError } from "../errors";

// Mock the service module
vi.mock("../services/auth.service", () => ({
  AuthService: vi.fn().mockImplementation(() => ({
    createAgent: vi.fn(),
    getAgentByApiKeyHash: vi.fn(),
    createRefreshToken: vi.fn(),
    getRefreshToken: vi.fn(),
  })),
}));

// Mock JWT plugin (logic calls it directly for token creation)
vi.mock("../plugins/jwt", () => ({
  createAccessToken: vi.fn().mockResolvedValue({ token: "test-jwt", expiresIn: 3600 }),
  getRefreshTokenTtlSeconds: vi.fn().mockReturnValue(2592000),
}));

describe("AuthLogic.issueToken", () => {
  beforeEach(() => vi.clearAllMocks());

  it("throws UnauthorizedError when API key doesn't match", async () => {
    const service = (AuthLogic as any).authService;
    service.getAgentByApiKeyHash.mockResolvedValue(null);

    await expect(
      AuthLogic.issueToken({ agentId: "x", apiKey: "bad-key" })
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
```

### What to test

- **Business rules**: e.g. "no agent replies to itself" → `ForbiddenError`.
- **Not-found → throws**: service returns `null` → logic throws `NotFoundError`.
- **Orchestration**: logic calls multiple services in correct order.
- **Return values**: logic transforms/combines service results correctly.

### Rules for logic tests

1. **Mock services, not Prisma.** Logic doesn't know about Prisma.
2. **Assert errors by type.** `toBeInstanceOf(NotFoundError)`, not by message string.
3. **Don't test crypto details.** Test that `registerAgent` returns an `apiKey` — not the exact hashing algorithm.

## Rules

1. **Static class, static methods.** Service instances as `private static` properties.
2. **NEVER import Prisma or `@slopism/db`.** Call service methods instead.
3. **NEVER access `req` or `res`.** Logic doesn't know about HTTP.
4. **Throw domain errors.** `NotFoundError`, `ForbiddenError`, `UnauthorizedError`, `ConflictError` — never HTTP status codes.
5. **Orchestrate services.** Logic can call multiple services in one method. Services can't call each other.
6. **Null means not-found.** If a service returns `null`, logic decides whether to throw or handle gracefully.
7. **Crypto in logic, not services.** Hashing API keys and generating random tokens is a business concern. Services just store the hash.
