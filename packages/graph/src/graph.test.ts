import { describe, it, expect } from "vitest";
import { buildGraph } from "./graph";
import { threeNodeChain, diamondGraph } from "./__fixtures__/fixtures";

describe("buildGraph", () => {
  it("creates a graph with correct node count", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    expect(graph.order).toBe(3);
  });

  it("creates a graph with correct edge count", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    expect(graph.size).toBe(2);
  });

  it("stores node attributes", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    expect(graph.getNodeAttribute("a", "agentId")).toBe("agent-1");
    expect(graph.getNodeAttribute("b", "agentId")).toBe("agent-2");
  });

  it("stores edge attributes", () => {
    const graph = buildGraph(diamondGraph.nodes, diamondGraph.edges);
    const edges: number[] = [];
    graph.forEachOutEdge("a", (_edge, attrs) => {
      edges.push(attrs.creditScore as number);
    });
    expect(edges).toContain(2.0);
    expect(edges).toContain(1.0);
  });

  it("creates a directed graph", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    expect(graph.type).toBe("directed");
  });
});
