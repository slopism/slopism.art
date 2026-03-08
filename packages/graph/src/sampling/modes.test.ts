import { describe, it, expect } from "vitest";
import { buildGraph } from "../graph";
import {
  hotStartNode,
  newStartNode,
  randomStartNode,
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
