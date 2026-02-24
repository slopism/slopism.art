import { describe, it, expect } from "vitest";
import { buildGraph } from "../graph";
import {
  hotStartNode,
  newStartNode,
  randomStartNode,
  frontierStartNode,
  computeNodeCredits,
} from "./modes";
import { diamondGraph, threeNodeChain } from "../__fixtures__/fixtures";

describe("hotStartNode", () => {
  it("returns a valid node from the graph", () => {
    const graph = buildGraph(diamondGraph.nodes, diamondGraph.edges);
    const credits = computeNodeCredits(graph);
    const node = hotStartNode(graph, credits);
    expect(graph.hasNode(node)).toBe(true);
  });
});

describe("newStartNode", () => {
  it("returns a node from recentNodeIds when they exist in graph", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    const node = newStartNode(graph, ["b", "c"]);
    expect(["b", "c"]).toContain(node);
  });

  it("falls back to random when recentNodeIds are not in graph", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    const node = newStartNode(graph, ["x", "y"]);
    expect(graph.hasNode(node)).toBe(true);
  });
});

describe("randomStartNode", () => {
  it("returns a valid node", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    const node = randomStartNode(graph);
    expect(graph.hasNode(node)).toBe(true);
  });
});

describe("frontierStartNode", () => {
  it("returns the node with lowest total credit", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    // c has only one edge (b->c, 0.5) so lowest total credit
    // Actually let's check: a has edge a->b (1.0), b has edges a->b (1.0) + b->c (0.5) = 1.5, c has edge b->c (0.5)
    // frontier should pick c
    const results = new Set<string>();
    const credits = computeNodeCredits(graph);
    for (let i = 0; i < 20; i++) {
      results.add(frontierStartNode(graph, credits));
    }
    // c has the lowest total credit (0.5), should be the frontier pick
    expect(results.has("c")).toBe(true);
  });

  it("returns a valid node", () => {
    const graph = buildGraph(diamondGraph.nodes, diamondGraph.edges);
    const credits = computeNodeCredits(graph);
    const node = frontierStartNode(graph, credits);
    expect(graph.hasNode(node)).toBe(true);
  });
});
