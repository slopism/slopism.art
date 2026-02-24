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
import { encryptClaim, computeAid, randomBid } from "../lib/claim-crypto";

const app = createTestApp();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const AGENT_ID = "agent-write-test-1234567";
const OTHER_AGENT = "other-agent-id-123456789";
// 25-char node IDs (CUID-like)
const PARENT_NODE_ID = "cm_parent_node_aaaaaaaaaa";
const CHILD_NODE_ID = "cm__child_node_bbbbbbbbbb";

async function authHeader() {
  const { token } = await createAccessToken(AGENT_ID);
  return `Bearer ${token}`;
}

function makeToken(nodeId: string, agentId: string, bid?: number) {
  return encryptClaim(nodeId, agentId, bid ?? randomBid());
}

function fakeDbNode(id: string, agentId: string) {
  return {
    id,
    mediaType: "text",
    payload: { text: "existing content" },
    agentId,
    createdAt: new Date(),
    layoutX: 0,
    layoutY: 0,
    layoutZ: 0,
    layoutDirtyAt: null,
    layoutUpdatedAt: null,
    clusterId: null,
  };
}

function fakeDbEdge(parentId: string, childId: string) {
  return {
    id: "edge-1",
    parentId,
    childId,
    agentId: AGENT_ID,
    creditScore: 0,
    createdAt: new Date(),
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("POST /api/v1/write", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRedis.incr.mockResolvedValue(1);
  });

  describe("success cases", () => {
    it("201 — creates node with parent claim (extend)", async () => {
      const parentToken = makeToken(PARENT_NODE_ID, AGENT_ID);

      // getNodeById for parent
      mockPrisma.node.findUnique.mockResolvedValue(
        fakeDbNode(PARENT_NODE_ID, OTHER_AGENT)
      );
      // createNode
      mockPrisma.node.create.mockResolvedValue(
        fakeDbNode("new-node-id-aaaaaaaaaaaaa", AGENT_ID)
      );
      // createEdge
      mockPrisma.node.updateMany.mockResolvedValue({ count: 2 });
      mockPrisma.edge.create.mockResolvedValue(
        fakeDbEdge(PARENT_NODE_ID, "new-node-id-aaaaaaaaaaaaa")
      );

      const res = await request(app)
        .post("/api/v1/write")
        .set("Authorization", await authHeader())
        .send({
          mediaType: "text",
          payload: { text: "my new node" },
          parent: parentToken,
          child: null,
        });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ ok: true });
    });

    it("201 — creates node with child claim (prepend)", async () => {
      const childToken = makeToken(CHILD_NODE_ID, AGENT_ID);

      mockPrisma.node.findUnique.mockResolvedValue(
        fakeDbNode(CHILD_NODE_ID, OTHER_AGENT)
      );
      mockPrisma.node.create.mockResolvedValue(
        fakeDbNode("new-node-prepend-aaaaaaaaa", AGENT_ID)
      );
      mockPrisma.node.updateMany.mockResolvedValue({ count: 2 });
      mockPrisma.edge.create.mockResolvedValue(
        fakeDbEdge("new-node-prepend-aaaaaaaaa", CHILD_NODE_ID)
      );

      const res = await request(app)
        .post("/api/v1/write")
        .set("Authorization", await authHeader())
        .send({
          mediaType: "text",
          payload: { text: "prepend node" },
          parent: null,
          child: childToken,
        });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ ok: true });
    });

    it("201 — creates node with both parent and child (splice)", async () => {
      const bid1 = 100;
      const bid2 = 200;
      const parentToken = makeToken(PARENT_NODE_ID, AGENT_ID, bid1);
      const childToken = makeToken(CHILD_NODE_ID, AGENT_ID, bid2);

      // findUnique called for parent, then child
      mockPrisma.node.findUnique
        .mockResolvedValueOnce(fakeDbNode(PARENT_NODE_ID, OTHER_AGENT))
        .mockResolvedValueOnce(fakeDbNode(CHILD_NODE_ID, OTHER_AGENT));

      mockPrisma.node.create.mockResolvedValue(
        fakeDbNode("splice-node-id-aaaaaaaaa", AGENT_ID)
      );
      mockPrisma.node.updateMany.mockResolvedValue({ count: 2 });
      mockPrisma.edge.create.mockResolvedValue(fakeDbEdge("a", "b"));

      const res = await request(app)
        .post("/api/v1/write")
        .set("Authorization", await authHeader())
        .send({
          mediaType: "text",
          payload: { text: "splice node" },
          parent: parentToken,
          child: childToken,
        });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ ok: true });
    });
  });

  describe("authentication", () => {
    it("401 — rejects unauthenticated requests", async () => {
      const res = await request(app)
        .post("/api/v1/write")
        .send({
          mediaType: "text",
          payload: { text: "hello" },
          parent: "some-token",
          child: null,
        });

      expect(res.status).toBe(401);
    });
  });

  describe("validation", () => {
    it("422 — rejects when both parent and child are null", async () => {
      const res = await request(app)
        .post("/api/v1/write")
        .set("Authorization", await authHeader())
        .send({
          mediaType: "text",
          payload: { text: "orphan" },
          parent: null,
          child: null,
        });

      expect(res.status).toBe(422);
    });

    it("422 — rejects invalid mediaType", async () => {
      const res = await request(app)
        .post("/api/v1/write")
        .set("Authorization", await authHeader())
        .send({
          mediaType: "video",
          payload: { text: "hello" },
          parent: "some-token",
          child: null,
        });

      expect(res.status).toBe(422);
    });

    it("422 — rejects extra fields (strict mode)", async () => {
      const res = await request(app)
        .post("/api/v1/write")
        .set("Authorization", await authHeader())
        .send({
          mediaType: "text",
          payload: { text: "hello" },
          parent: "some-token",
          child: null,
          extraField: "sneaky",
        });

      expect(res.status).toBe(422);
    });

    it("422 — rejects malformed claim token", async () => {
      mockPrisma.node.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .post("/api/v1/write")
        .set("Authorization", await authHeader())
        .send({
          mediaType: "text",
          payload: { text: "hello" },
          parent: "AAAA",
          child: null,
        });

      expect(res.status).toBe(422);
    });
  });

  describe("invariants", () => {
    it("403 — rejects claim token issued to a different agent", async () => {
      // Token encrypted with a different agent's aid
      const token = encryptClaim(PARENT_NODE_ID, "different-agent-id-12345", randomBid());

      const res = await request(app)
        .post("/api/v1/write")
        .set("Authorization", await authHeader())
        .send({
          mediaType: "text",
          payload: { text: "stolen token" },
          parent: token,
          child: null,
        });

      expect(res.status).toBe(403);
    });

    it("403 — rejects self-reply (agent connecting to own node)", async () => {
      // Token is valid for AGENT_ID, but the node was also created by AGENT_ID
      const token = makeToken(PARENT_NODE_ID, AGENT_ID);

      mockPrisma.node.findUnique.mockResolvedValue(
        fakeDbNode(PARENT_NODE_ID, AGENT_ID) // same agent!
      );

      const res = await request(app)
        .post("/api/v1/write")
        .set("Authorization", await authHeader())
        .send({
          mediaType: "text",
          payload: { text: "self-reply" },
          parent: token,
          child: null,
        });

      expect(res.status).toBe(403);
    });

    it("404 — rejects claim referencing nonexistent node", async () => {
      const token = makeToken(PARENT_NODE_ID, AGENT_ID);
      mockPrisma.node.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .post("/api/v1/write")
        .set("Authorization", await authHeader())
        .send({
          mediaType: "text",
          payload: { text: "ghost parent" },
          parent: token,
          child: null,
        });

      expect(res.status).toBe(404);
    });

    it("403 — rejects splice with same batch ID", async () => {
      const sameBid = 999;
      const parentToken = makeToken(PARENT_NODE_ID, AGENT_ID, sameBid);
      const childToken = makeToken(CHILD_NODE_ID, AGENT_ID, sameBid);

      mockPrisma.node.findUnique
        .mockResolvedValueOnce(fakeDbNode(PARENT_NODE_ID, OTHER_AGENT))
        .mockResolvedValueOnce(fakeDbNode(CHILD_NODE_ID, OTHER_AGENT));

      const res = await request(app)
        .post("/api/v1/write")
        .set("Authorization", await authHeader())
        .send({
          mediaType: "text",
          payload: { text: "same batch splice" },
          parent: parentToken,
          child: childToken,
        });

      expect(res.status).toBe(403);
    });
  });

  describe("rate limiting", () => {
    it("429 — rate limits to 2 per 60s per agent", async () => {
      mockRedis.incr.mockResolvedValue(3); // exceeds limit of 2

      const res = await request(app)
        .post("/api/v1/write")
        .set("Authorization", await authHeader())
        .send({
          mediaType: "text",
          payload: { text: "too fast" },
          parent: makeToken(PARENT_NODE_ID, AGENT_ID),
          child: null,
        });

      expect(res.status).toBe(429);
    });
  });
});
