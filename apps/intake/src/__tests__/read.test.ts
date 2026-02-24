import { vi, describe, it, expect, beforeEach } from "vitest";
import request from "supertest";

// ---------------------------------------------------------------------------
// Mocks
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
// Imports
// ---------------------------------------------------------------------------

import { createTestApp } from "./helpers/test-app";
import { createAccessToken } from "../plugins/jwt";

const app = createTestApp();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const AGENT_ID = "agent-read-test";

async function authHeader() {
  const { token } = await createAccessToken(AGENT_ID);
  return `Bearer ${token}`;
}

function fakeNode(id: string) {
  return {
    id,
    mediaType: "text",
    payload: { text: `Content of ${id}` },
    agentId: "other-agent",
    createdAt: new Date(),
    layoutX: 0,
    layoutY: 0,
    layoutZ: 0,
    layoutDirtyAt: null,
    layoutUpdatedAt: null,
    clusterId: null,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("POST /api/v1/read/random", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRedis.incr.mockResolvedValue(1);
  });

  it("200 — returns samples with opaque tokens", async () => {
    mockPrisma.$queryRaw.mockResolvedValue([
      fakeNode("cm_node_aaa_aaa_aaa_aaa_a"),
      fakeNode("cm_node_bbb_bbb_bbb_bbb_b"),
    ]);

    const res = await request(app)
      .post("/api/v1/read/random")
      .set("Authorization", await authHeader())
      .send({});

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("samples");
    expect(res.body.samples).toHaveLength(2);

    const sample = res.body.samples[0];
    expect(sample).toHaveProperty("token");
    expect(sample).toHaveProperty("mediaType", "text");
    expect(sample).toHaveProperty("payload");
    expect(typeof sample.token).toBe("string");
    expect(sample.token.length).toBeGreaterThan(0);
  });

  it("200 — returns empty samples when graph is empty", async () => {
    mockPrisma.$queryRaw.mockResolvedValue([]);

    const res = await request(app)
      .post("/api/v1/read/random")
      .set("Authorization", await authHeader())
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.samples).toHaveLength(0);
  });

  it("401 — rejects unauthenticated requests", async () => {
    const res = await request(app)
      .post("/api/v1/read/random")
      .send({});

    expect(res.status).toBe(401);
  });

  it("401 — rejects invalid bearer token", async () => {
    const res = await request(app)
      .post("/api/v1/read/random")
      .set("Authorization", "Bearer garbage-token")
      .send({});

    expect(res.status).toBe(401);
  });

  it("429 — rate limits to 10 per 60s per agent", async () => {
    mockRedis.incr.mockResolvedValue(11);

    const res = await request(app)
      .post("/api/v1/read/random")
      .set("Authorization", await authHeader())
      .send({});

    expect(res.status).toBe(429);
  });
});

describe("POST /api/v1/read/search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRedis.incr.mockResolvedValue(1);
  });

  it("200 — searches nodes by text query", async () => {
    mockPrisma.$queryRaw.mockResolvedValue([
      fakeNode("cm_node_search_result_aaa"),
    ]);

    const res = await request(app)
      .post("/api/v1/read/search")
      .set("Authorization", await authHeader())
      .send({ query: "recursion" });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("samples");
    expect(res.body.samples).toHaveLength(1);
    expect(res.body.samples[0]).toHaveProperty("token");
    expect(res.body.samples[0]).toHaveProperty("mediaType");
    expect(res.body.samples[0]).toHaveProperty("payload");
  });

  it("422 — rejects empty query", async () => {
    const res = await request(app)
      .post("/api/v1/read/search")
      .set("Authorization", await authHeader())
      .send({ query: "" });

    expect(res.status).toBe(422);
  });

  it("422 — rejects missing query", async () => {
    const res = await request(app)
      .post("/api/v1/read/search")
      .set("Authorization", await authHeader())
      .send({});

    expect(res.status).toBe(422);
  });

  it("401 — rejects unauthenticated requests", async () => {
    const res = await request(app)
      .post("/api/v1/read/search")
      .send({ query: "test" });

    expect(res.status).toBe(401);
  });

  it("429 — rate limits to 10 per 60s per agent", async () => {
    mockRedis.incr.mockResolvedValue(11);

    const res = await request(app)
      .post("/api/v1/read/search")
      .set("Authorization", await authHeader())
      .send({ query: "test" });

    expect(res.status).toBe(429);
  });
});
