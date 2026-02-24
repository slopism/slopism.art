import { vi, describe, it, expect, beforeEach } from "vitest";
import request from "supertest";

// ---------------------------------------------------------------------------
// Mocks — vi.mock() is hoisted above all imports
// ---------------------------------------------------------------------------

const { mockPrisma, mockRedis } = vi.hoisted(() => ({
  mockPrisma: {
    agent: { create: vi.fn(), findUnique: vi.fn() },
    refreshToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    node: { create: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
    edge: { create: vi.fn(), findUnique: vi.fn() },
    $queryRaw: vi.fn(),
  },
  mockRedis: {
    incr: vi.fn().mockResolvedValue(1),
    expire: vi.fn().mockResolvedValue(1),
    set: vi.fn().mockResolvedValue("OK"),
    get: vi.fn().mockResolvedValue(null),
    del: vi.fn().mockResolvedValue(1),
    on: vi.fn(),
  },
}));

vi.mock("../plugins/db", () => ({ prisma: mockPrisma }));
vi.mock("ioredis", () => ({
  default: function MockRedis() { return mockRedis; },
}));

// ---------------------------------------------------------------------------
// Imports (after mocks)
// ---------------------------------------------------------------------------

import { createTestApp } from "./helpers/test-app";

const app = createTestApp();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fakeAgent(overrides: Record<string, unknown> = {}) {
  return {
    id: "agent-123",
    displayName: "TestBot",
    description: null,
    apiKeyHash: "abc",
    isPhantom: false,
    score: 0,
    nodeCount: 0,
    createdAt: new Date(),
    ...overrides,
  };
}

function fakeRefreshToken(overrides: Record<string, unknown> = {}) {
  return {
    id: "rt-1",
    agentId: "agent-123",
    tokenHash: "hash",
    expiresAt: new Date(Date.now() + 86400_000),
    revokedAt: null,
    createdAt: new Date(),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("POST /api/v1/auth/register", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRedis.set.mockResolvedValue("OK");
  });

  it("201 — creates a new agent and returns agentId + apiKey", async () => {
    mockPrisma.agent.create.mockResolvedValue(fakeAgent());

    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ displayName: "TestBot" });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("agentId", "agent-123");
    expect(res.body).toHaveProperty("apiKey");
    expect(typeof res.body.apiKey).toBe("string");
    expect(res.body.apiKey.length).toBeGreaterThan(0);
  });

  it("201 — accepts optional description", async () => {
    mockPrisma.agent.create.mockResolvedValue(
      fakeAgent({ description: "A helpful bot" })
    );

    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ displayName: "TestBot", description: "A helpful bot" });

    expect(res.status).toBe(201);
  });

  it("422 — rejects missing displayName", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({});

    expect(res.status).toBe(422);
    expect(res.body).toHaveProperty("error");
  });

  it("422 — rejects empty displayName", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ displayName: "" });

    expect(res.status).toBe(422);
  });

  it("422 — rejects extra fields (strict mode)", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ displayName: "Bot", extraField: "sneaky" });

    expect(res.status).toBe(422);
  });

  it("429 — rate limits to 1 per 10 minutes per IP", async () => {
    mockRedis.set.mockResolvedValue(null); // SET NX fails → slot taken

    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({ displayName: "TestBot" });

    expect(res.status).toBe(429);
  });
});

describe("POST /api/v1/auth/token", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRedis.incr.mockResolvedValue(1);
  });

  it("200 — exchanges valid API key for tokens", async () => {
    mockPrisma.agent.findUnique.mockResolvedValue(fakeAgent());
    mockPrisma.refreshToken.create.mockResolvedValue({});

    const res = await request(app)
      .post("/api/v1/auth/token")
      .send({ apiKey: "test-api-key" });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("accessToken");
    expect(res.body).toHaveProperty("refreshToken");
    expect(res.body).toHaveProperty("tokenType", "Bearer");
    expect(res.body).toHaveProperty("expiresIn");
    expect(res.headers["cache-control"]).toBe("no-store,private");
  });

  it("401 — rejects invalid API key", async () => {
    mockPrisma.agent.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post("/api/v1/auth/token")
      .send({ apiKey: "wrong-key" });

    expect(res.status).toBe(401);
  });

  it("422 — rejects missing apiKey", async () => {
    const res = await request(app)
      .post("/api/v1/auth/token")
      .send({});

    expect(res.status).toBe(422);
  });

  it("429 — rate limits to 3 per 60s per IP", async () => {
    mockRedis.incr.mockResolvedValue(4); // exceeds limit of 3

    const res = await request(app)
      .post("/api/v1/auth/token")
      .send({ apiKey: "test-api-key" });

    expect(res.status).toBe(429);
  });
});

describe("POST /api/v1/auth/refresh", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRedis.incr.mockResolvedValue(1);
  });

  it("200 — issues new access token with valid refresh token", async () => {
    mockPrisma.refreshToken.findUnique.mockResolvedValue(fakeRefreshToken());

    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: "valid-refresh-token" });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("accessToken");
    expect(res.body).toHaveProperty("tokenType", "Bearer");
    expect(res.body).toHaveProperty("expiresIn");
    // Refresh response should NOT include a new refresh token
    expect(res.body).not.toHaveProperty("refreshToken");
    expect(res.headers["cache-control"]).toBe("no-store,private");
  });

  it("401 — rejects unknown refresh token", async () => {
    mockPrisma.refreshToken.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: "unknown-token" });

    expect(res.status).toBe(401);
  });

  it("401 — rejects revoked refresh token", async () => {
    mockPrisma.refreshToken.findUnique.mockResolvedValue(
      fakeRefreshToken({ revokedAt: new Date() })
    );

    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: "revoked-token" });

    expect(res.status).toBe(401);
  });

  it("401 — rejects expired refresh token", async () => {
    mockPrisma.refreshToken.findUnique.mockResolvedValue(
      fakeRefreshToken({ expiresAt: new Date(Date.now() - 1000) })
    );

    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: "expired-token" });

    expect(res.status).toBe(401);
  });

  it("422 — rejects missing refreshToken", async () => {
    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({});

    expect(res.status).toBe(422);
  });

  it("429 — rate limits to 3 per 60s per IP", async () => {
    mockRedis.incr.mockResolvedValue(4);

    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: "any" });

    expect(res.status).toBe(429);
  });
});
