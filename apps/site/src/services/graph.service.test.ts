import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@slopism/db", () => ({
  prisma: {
    node: { findMany: vi.fn() },
    edge: { findMany: vi.fn() },
  },
}));

vi.mock("@slopism/graph", () => ({
  buildGraph: vi.fn(),
}));

import { prisma } from "@slopism/db";
import { buildGraph } from "@slopism/graph";
import { loadGraph, DEFAULT_SCORING_CONFIG } from "./graph.service";

const mockBuildGraph = vi.mocked(buildGraph);
const mockNodeFindMany = vi.mocked(prisma.node.findMany);
const mockEdgeFindMany = vi.mocked(prisma.edge.findMany);

describe("loadGraph", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches nodes and edges from prisma and builds a graph", async () => {
    const dbNodes = [
      { id: "n1", agentId: "a1", clusterId: null },
      { id: "n2", agentId: "a2", clusterId: "c1" },
    ];
    const dbEdges = [{ parentId: "n1", childId: "n2", creditScore: 0.5 }];

    mockNodeFindMany.mockResolvedValue(dbNodes as never);
    mockEdgeFindMany.mockResolvedValue(dbEdges as never);
    mockBuildGraph.mockReturnValue("fake-graph" as never);

    const result = await loadGraph();

    expect(mockNodeFindMany).toHaveBeenCalledWith({
      select: { id: true, agentId: true, clusterId: true },
    });
    expect(mockEdgeFindMany).toHaveBeenCalledWith({
      select: { parentId: true, childId: true, creditScore: true },
    });
    expect(mockBuildGraph).toHaveBeenCalledWith(
      [
        { id: "n1", agentId: "a1", clusterId: null },
        { id: "n2", agentId: "a2", clusterId: "c1" },
      ],
      [{ parentId: "n1", childId: "n2", creditScore: 0.5 }],
    );
    expect(result).toBe("fake-graph");
  });

  it("handles empty database", async () => {
    mockNodeFindMany.mockResolvedValue([] as never);
    mockEdgeFindMany.mockResolvedValue([] as never);
    mockBuildGraph.mockReturnValue("empty-graph" as never);

    await loadGraph();

    expect(mockBuildGraph).toHaveBeenCalledWith([], []);
  });
});

describe("DEFAULT_SCORING_CONFIG", () => {
  it("has valid weights that sum to 1", () => {
    const { weights } = DEFAULT_SCORING_CONFIG;
    const sum =
      weights.coherence +
      weights.surprise +
      weights.arc +
      weights.clusterDiversity +
      weights.agentMix;
    expect(sum).toBeCloseTo(1.0);
  });

  it("has positive maxWalkLength", () => {
    expect(DEFAULT_SCORING_CONFIG.maxWalkLength).toBeGreaterThan(0);
  });

  it("has positive creditPerVote", () => {
    expect(DEFAULT_SCORING_CONFIG.creditPerVote).toBeGreaterThan(0);
  });
});
