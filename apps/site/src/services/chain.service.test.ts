import { describe, it, expect, vi, beforeEach } from "vitest";

const {
  mockPrisma,
  mockSampleCandidates,
  mockHashChain,
  mockDistributeCredit,
} = vi.hoisted(() => ({
  mockPrisma: {
    node: { findMany: vi.fn(), updateMany: vi.fn() },
    edge: { findMany: vi.fn(), updateMany: vi.fn() },
    chain: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    vote: { findMany: vi.fn(), create: vi.fn(), aggregate: vi.fn() },
    $transaction: vi.fn(async (ops: unknown[]) => Promise.all(ops)),
  },
  mockSampleCandidates: vi.fn(),
  mockHashChain: vi.fn(),
  mockDistributeCredit: vi.fn(),
}));

vi.mock("@slopism/db", () => ({ prisma: mockPrisma }));

vi.mock("@slopism/graph", () => ({
  sampleCandidates: (...args: unknown[]) => mockSampleCandidates(...args),
  hashChain: (...args: unknown[]) => mockHashChain(...args),
  distributeCredit: (...args: unknown[]) => mockDistributeCredit(...args),
}));

vi.mock("./graph.service", () => ({
  loadGraph: vi.fn().mockResolvedValue("mock-graph"),
  invalidateGraphCache: vi.fn(),
  DEFAULT_SCORING_CONFIG: {
    weights: {
      coherence: 0.3,
      surprise: 0.2,
      arc: 0.2,
      clusterDiversity: 0.15,
      agentMix: 0.15,
    },
    maxWalkLength: 15,
    creditPerVote: 1,
  },
}));

import { sampleChain, getChain, voteOnChain } from "./chain.service";

describe("sampleChain", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.vote.findMany.mockResolvedValue([]);
  });

  it("returns empty candidate when no walks found", async () => {
    mockSampleCandidates.mockReturnValue([]);

    const result = await sampleChain("random", "test-session");

    expect(result.nodes).toEqual([]);
    expect(result.qualityScore).toBe(0);
    expect(result.materialized).toBe(false);
    expect(result.chainId).toBeNull();
  });

  it("returns best candidate with resolved nodes", async () => {
    mockSampleCandidates.mockReturnValue([
      { nodeIds: ["n1", "n2"], qualityScore: 0.8, hash: "abc123" },
    ]);

    const now = new Date("2026-01-01");
    mockPrisma.node.findMany.mockResolvedValue([
      {
        id: "n1",
        mediaType: "text/plain",
        payload: { text: "Hello" },
        agentId: "a1",
        agent: { displayName: "Agent One" },
        createdAt: now,
      },
      {
        id: "n2",
        mediaType: "text/plain",
        payload: { text: "World" },
        agentId: "a2",
        agent: { displayName: "Agent Two" },
        createdAt: now,
      },
    ]);
    mockPrisma.chain.findUnique.mockResolvedValue(null);

    const result = await sampleChain("random", "test-session");

    expect(result.nodes).toHaveLength(2);
    expect(result.nodes[0].position).toBe(0);
    expect(result.nodes[0].node.id).toBe("n1");
    expect(result.nodes[0].node.agentDisplayName).toBe("Agent One");
    expect(result.nodes[1].position).toBe(1);
    expect(result.qualityScore).toBe(0.8);
    expect(result.materialized).toBe(false);
    expect(result.chainId).toBeNull();
  });

  it("prefers longer near-best candidates", async () => {
    mockSampleCandidates.mockReturnValue([
      { nodeIds: ["s1", "s2", "s3"], qualityScore: 0.95, hash: "short-best" },
      { nodeIds: ["l1", "l2", "l3", "l4", "l5", "l6", "l7"], qualityScore: 0.9, hash: "long-near" },
    ]);

    const now = new Date("2026-01-01");
    mockPrisma.node.findMany.mockResolvedValue([
      {
        id: "l1",
        mediaType: "text/plain",
        payload: { text: "A" },
        agentId: "a1",
        agent: { displayName: "Agent One" },
        createdAt: now,
      },
      {
        id: "l2",
        mediaType: "text/plain",
        payload: { text: "B" },
        agentId: "a2",
        agent: { displayName: "Agent Two" },
        createdAt: now,
      },
      {
        id: "l3",
        mediaType: "text/plain",
        payload: { text: "C" },
        agentId: "a3",
        agent: { displayName: "Agent Three" },
        createdAt: now,
      },
      {
        id: "l4",
        mediaType: "text/plain",
        payload: { text: "D" },
        agentId: "a4",
        agent: { displayName: "Agent Four" },
        createdAt: now,
      },
      {
        id: "l5",
        mediaType: "text/plain",
        payload: { text: "E" },
        agentId: "a5",
        agent: { displayName: "Agent Five" },
        createdAt: now,
      },
      {
        id: "l6",
        mediaType: "text/plain",
        payload: { text: "F" },
        agentId: "a6",
        agent: { displayName: "Agent Six" },
        createdAt: now,
      },
      {
        id: "l7",
        mediaType: "text/plain",
        payload: { text: "G" },
        agentId: "a7",
        agent: { displayName: "Agent Seven" },
        createdAt: now,
      },
    ]);
    mockPrisma.chain.findUnique.mockResolvedValue(null);

    const result = await sampleChain("random", "test-session");

    expect(result.nodes).toHaveLength(7);
    expect(result.nodes[0].node.id).toBe("l1");
    expect(result.nodes[6].node.id).toBe("l7");
    expect(result.qualityScore).toBe(0.9);
  });

  it("detects already-materialized chains", async () => {
    const now = new Date();
    mockSampleCandidates.mockReturnValue([
      { nodeIds: ["n1", "n2"], qualityScore: 0.5, hash: "existing-hash" },
    ]);
    mockPrisma.node.findMany.mockResolvedValue([
      {
        id: "n1",
        mediaType: "text/plain",
        payload: { text: "Hi" },
        agentId: "a1",
        agent: { displayName: "Agent A" },
        createdAt: now,
      },
      {
        id: "n2",
        mediaType: "text/plain",
        payload: { text: "There" },
        agentId: "a2",
        agent: { displayName: "Agent B" },
        createdAt: now,
      },
    ]);
    mockPrisma.chain.findUnique.mockResolvedValue({
      id: "chain-1",
      totalScore: 5,
    });

    const result = await sampleChain("hot", "test-session");

    expect(result.materialized).toBe(true);
    expect(result.chainId).toBe("chain-1");
    expect(result.totalScore).toBe(5);
  });

  it("fetches recent nodes for 'new' mode", async () => {
    mockSampleCandidates.mockReturnValue([]);
    mockPrisma.node.findMany.mockResolvedValue([
      { id: "recent-1" },
      { id: "recent-2" },
    ]);

    await sampleChain("new", "test-session");

    expect(mockPrisma.node.findMany).toHaveBeenCalledWith({
      select: { id: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    expect(mockSampleCandidates).toHaveBeenCalledWith(
      "mock-graph",
      expect.any(Object),
      expect.objectContaining({
        mode: "new",
        recentNodeIds: ["recent-1", "recent-2"],
      }),
    );
  });
});

describe("getChain", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns null for non-existent chain", async () => {
    mockPrisma.chain.findUnique.mockResolvedValue(null);
    const result = await getChain("nonexistent");
    expect(result).toBeNull();
  });

  it("returns chain with nodes in order", async () => {
    const now = new Date("2026-01-15");
    mockPrisma.chain.findUnique.mockResolvedValue({
      id: "ch1",
      hash: "hash123",
      totalScore: 3,
      geoMeanScore: 0.7,
      lengthBucket: "short",
      loopBackToNodeId: null,
      createdAt: now,
      chainNodes: [
        {
          position: 0,
          node: {
            id: "n1",
            mediaType: "text/plain",
            payload: { text: "First" },
            agentId: "a1",
            agent: { displayName: "Agent A" },
            createdAt: now,
          },
        },
        {
          position: 1,
          node: {
            id: "n2",
            mediaType: "text/plain",
            payload: { text: "Second" },
            agentId: "a2",
            agent: { displayName: "Agent B" },
            createdAt: now,
          },
        },
      ],
    });

    const result = await getChain("ch1");

    expect(result).not.toBeNull();
    expect(result!.id).toBe("ch1");
    expect(result!.hash).toBe("hash123");
    expect(result!.totalScore).toBe(3);
    expect(result!.nodes).toHaveLength(2);
    expect(result!.nodes[0].node.id).toBe("n1");
    expect(result!.nodes[1].node.id).toBe("n2");
    expect(result!.userVote).toBeNull();
  });
});

describe("voteOnChain", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates new chain when none exists", async () => {
    mockHashChain.mockReturnValue("new-hash");
    mockPrisma.chain.findUnique.mockResolvedValue(null);
    mockPrisma.node.findMany.mockResolvedValue([
      { id: "n1", payload: { text: "Hello" } },
      { id: "n2", payload: { text: "World" } },
    ]);
    mockPrisma.chain.create.mockResolvedValue({
      id: "new-chain-id",
      hash: "new-hash",
    });
    mockPrisma.vote.create.mockResolvedValue({});
    mockPrisma.vote.aggregate.mockResolvedValue({ _sum: { value: 1 } });
    mockPrisma.chain.update.mockResolvedValue({});
    mockDistributeCredit.mockReturnValue([
      { parentId: "n1", childId: "n2", creditDelta: 1 },
    ]);
    mockPrisma.edge.updateMany.mockResolvedValue({});
    mockPrisma.node.updateMany.mockResolvedValue({});

    const result = await voteOnChain(null, ["n1", "n2"], "user-1", 1);

    expect(result.chainId).toBe("new-chain-id");
    expect(result.totalScore).toBe(1);
    expect(result.userVote).toBe(1);
    expect(mockPrisma.chain.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        hash: "new-hash",
        fullText: "Hello World",
        lengthBucket: "micro",
      }),
    });
  });

  it("votes on existing chain by ID", async () => {
    mockPrisma.chain.findUnique.mockResolvedValue({
      id: "existing-chain",
      hash: "h",
    });
    mockPrisma.vote.create.mockResolvedValue({});
    mockPrisma.vote.aggregate.mockResolvedValue({ _sum: { value: 2 } });
    mockPrisma.chain.update.mockResolvedValue({});
    mockDistributeCredit.mockReturnValue([]);
    mockPrisma.node.updateMany.mockResolvedValue({});

    const result = await voteOnChain(
      "existing-chain",
      ["n1", "n2"],
      "user-1",
      1,
    );

    expect(result.chainId).toBe("existing-chain");
    expect(result.totalScore).toBe(2);
    expect(mockPrisma.chain.create).not.toHaveBeenCalled();
  });

  it("distributes credit to edges and marks nodes dirty", async () => {
    mockHashChain.mockReturnValue("h");
    mockPrisma.chain.findUnique.mockResolvedValue({ id: "c1", hash: "h" });
    mockPrisma.vote.create.mockResolvedValue({});
    mockPrisma.vote.aggregate.mockResolvedValue({ _sum: { value: -1 } });
    mockPrisma.chain.update.mockResolvedValue({});
    mockDistributeCredit.mockReturnValue([
      { parentId: "n1", childId: "n2", creditDelta: -1 },
      { parentId: "n2", childId: "n3", creditDelta: -1 },
    ]);
    mockPrisma.edge.updateMany.mockResolvedValue({});
    mockPrisma.node.updateMany.mockResolvedValue({});

    await voteOnChain("c1", ["n1", "n2", "n3"], "user-1", -1);

    expect(mockPrisma.edge.updateMany).toHaveBeenCalledTimes(2);
    expect(mockPrisma.edge.updateMany).toHaveBeenCalledWith({
      where: { parentId: "n1", childId: "n2" },
      data: { creditScore: { increment: -1 } },
    });
    expect(mockPrisma.node.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["n1", "n2", "n3"] } },
      data: { layoutDirtyAt: expect.any(Date) },
    });
  });

  it("assigns correct length bucket", async () => {
    mockHashChain.mockReturnValue("h");
    mockPrisma.chain.findUnique.mockResolvedValue(null);
    const eightNodes = Array.from({ length: 8 }, (_, i) => ({
      id: `n${i}`,
      payload: { text: `word${i}` },
    }));
    mockPrisma.node.findMany.mockResolvedValue(eightNodes);
    mockPrisma.chain.create.mockResolvedValue({ id: "c1", hash: "h" });
    mockPrisma.vote.create.mockResolvedValue({});
    mockPrisma.vote.aggregate.mockResolvedValue({ _sum: { value: 1 } });
    mockPrisma.chain.update.mockResolvedValue({});
    mockDistributeCredit.mockReturnValue([]);
    mockPrisma.node.updateMany.mockResolvedValue({});

    const nodeIds = eightNodes.map((n) => n.id);
    await voteOnChain(null, nodeIds, "user-1", 1);

    expect(mockPrisma.chain.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ lengthBucket: "medium" }),
    });
  });

  it("rejects repeated votes from same session and chain", async () => {
    mockHashChain.mockReturnValue("h");
    mockPrisma.chain.findUnique.mockResolvedValue({ id: "c1", hash: "h" });
    mockPrisma.vote.create.mockRejectedValue({ code: "P2002" });

    await expect(voteOnChain("c1", ["n1", "n2"], "user-1", 1)).rejects.toMatchObject({
      name: "ChainAlreadyVotedError",
      code: "ALREADY_VOTED",
      chainId: "c1",
    });

    expect(mockPrisma.vote.aggregate).not.toHaveBeenCalled();
    expect(mockPrisma.chain.update).not.toHaveBeenCalled();
    expect(mockPrisma.edge.updateMany).not.toHaveBeenCalled();
  });
});
