import { describe, it, expect } from "vitest";
import { buildGraph } from "../graph";
import { sampleFeed } from "./feed";
import { embeddedChain } from "../__fixtures__/fixtures";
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

describe("sampleFeed", () => {
  it("returns up to the requested count", () => {
    const graph = buildGraph(embeddedChain.nodes, embeddedChain.edges);
    const feed = sampleFeed(graph, defaultConfig, 3);
    expect(feed.length).toBeLessThanOrEqual(3);
    expect(feed.length).toBeGreaterThan(0);
  });

  it("returns empty for empty graph", () => {
    const graph = buildGraph([], []);
    const feed = sampleFeed(graph, defaultConfig, 5);
    expect(feed).toEqual([]);
  });

  it("returns empty for count <= 0", () => {
    const graph = buildGraph(embeddedChain.nodes, embeddedChain.edges);
    expect(sampleFeed(graph, defaultConfig, 0)).toEqual([]);
    expect(sampleFeed(graph, defaultConfig, -1)).toEqual([]);
  });

  it("deduplicates candidates by hash", () => {
    const graph = buildGraph(embeddedChain.nodes, embeddedChain.edges);
    const feed = sampleFeed(graph, defaultConfig, 10);
    const hashes = feed.map((c) => c.hash);
    const uniqueHashes = new Set(hashes);
    expect(uniqueHashes.size).toBe(hashes.length);
  });

  it("all candidates have valid structure", () => {
    const graph = buildGraph(embeddedChain.nodes, embeddedChain.edges);
    const feed = sampleFeed(graph, defaultConfig, 5);

    for (const c of feed) {
      expect(c.nodeIds.length).toBeGreaterThanOrEqual(2);
      expect(c.hash).toMatch(/^[0-9a-f]{64}$/);
      expect(typeof c.qualityScore).toBe("number");
    }
  });
});
