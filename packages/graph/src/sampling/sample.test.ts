import { describe, it, expect } from "vitest";
import { buildGraph } from "../graph";
import { sampleCandidates } from "./sample";
import { threeNodeChain, embeddedChain } from "../__fixtures__/fixtures";
import type { ScoringConfig } from "../types";

const defaultConfig: ScoringConfig = {
  weights: {
    coherence: 0.1,
    surprise: 0.3,
    arc: 0.2,
    clusterDiversity: 0.2,
    agentMix: 0.2,
  },
  maxWalkLength: 20,
  creditPerVote: 0.1,
};

describe("sampleCandidates", () => {
  it("returns candidates sorted by quality score (best first)", () => {
    const graph = buildGraph(embeddedChain.nodes, embeddedChain.edges);
    const candidates = sampleCandidates(graph, defaultConfig, {
      mode: "random",
      candidateCount: 10,
    });

    for (let i = 1; i < candidates.length; i++) {
      expect(candidates[i - 1].qualityScore).toBeGreaterThanOrEqual(
        candidates[i].qualityScore,
      );
    }
  });

  it("returns empty array for empty graph", () => {
    const graph = buildGraph([], []);
    const candidates = sampleCandidates(graph, defaultConfig, {
      mode: "random",
      candidateCount: 5,
    });
    expect(candidates).toEqual([]);
  });

  it("each candidate has a valid hash", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    const candidates = sampleCandidates(graph, defaultConfig, {
      mode: "random",
      candidateCount: 5,
    });

    for (const c of candidates) {
      expect(c.hash).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("each candidate has at least 2 nodes", () => {
    const graph = buildGraph(embeddedChain.nodes, embeddedChain.edges);
    const candidates = sampleCandidates(graph, defaultConfig, {
      mode: "hot",
      candidateCount: 10,
    });

    for (const c of candidates) {
      expect(c.nodeIds.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("new mode returns only chains that include recent nodes", () => {
    const graph = buildGraph(embeddedChain.nodes, embeddedChain.edges);
    const candidates = sampleCandidates(graph, defaultConfig, {
      mode: "new",
      recentNodeIds: ["a"],
      candidateCount: 10,
    });

    expect(candidates.length).toBeGreaterThan(0);

    for (const c of candidates) {
      expect(c.nodeIds).toContain("a");
    }
  });

  it("new mode returns empty when no valid recent node exists in graph", () => {
    const graph = buildGraph(embeddedChain.nodes, embeddedChain.edges);
    const candidates = sampleCandidates(graph, defaultConfig, {
      mode: "new",
      recentNodeIds: ["missing-node-id"],
      candidateCount: 10,
    });

    expect(candidates).toEqual([]);
  });

  it("new mode falls back to non-dead-end nodes when recents have no outgoing edges", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    const candidates = sampleCandidates(graph, defaultConfig, {
      mode: "new",
      recentNodeIds: ["c"],
      candidateCount: 5,
    });

    // "c" has outDegree 0, so newStartNode skips it and falls back to random non-dead-end
    expect(candidates.length).toBeGreaterThan(0);
    for (const c of candidates) {
      expect(c.nodeIds[0]).not.toBe("c");
    }
  });

  it("new mode remains quality-ranked among fresh chains", () => {
    const graph = buildGraph(embeddedChain.nodes, embeddedChain.edges);
    const candidates = sampleCandidates(graph, defaultConfig, {
      mode: "new",
      recentNodeIds: ["a"],
      candidateCount: 25,
    });

    for (let i = 1; i < candidates.length; i++) {
      expect(candidates[i - 1].qualityScore).toBeGreaterThanOrEqual(
        candidates[i].qualityScore,
      );
    }
  });
});
