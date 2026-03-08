import { describe, it, expect } from "vitest";
import { buildGraph } from "../graph";
import { weightedWalk } from "./walk";
import {
  threeNodeChain,
  sameAgentGraph,
  cyclicGraph,
} from "../__fixtures__/fixtures";

describe("weightedWalk", () => {
  it("walks a linear chain to the end", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    const path = weightedWalk(graph, "a", 10);
    expect(path).toEqual(["a", "b", "c"]);
  });

  it("respects maxLen", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    const path = weightedWalk(graph, "a", 2);
    expect(path).toHaveLength(2);
  });

  it("terminates on dead-end", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    const path = weightedWalk(graph, "c", 10);
    expect(path).toEqual(["c"]);
  });

  it("terminates on revisit (cycle)", () => {
    const graph = buildGraph(cyclicGraph.nodes, cyclicGraph.edges);
    const path = weightedWalk(graph, "a", 10);
    // Should visit a, b, c but not revisit a
    expect(path).toEqual(["a", "b", "c"]);
  });

  it("skips same-agent children by default", () => {
    const graph = buildGraph(sameAgentGraph.nodes, sameAgentGraph.edges);
    const path = weightedWalk(graph, "a", 10);
    // a (agent-1) should skip b (agent-1) and go to c (agent-2)
    expect(path).toEqual(["a", "c"]);
  });

  it("allows same-agent children when enforceAgentDiversity is false", () => {
    const graph = buildGraph(sameAgentGraph.nodes, sameAgentGraph.edges);
    // Run multiple times since b has higher weight — it should be chosen most of the time
    let foundB = false;
    for (let i = 0; i < 20; i++) {
      const path = weightedWalk(graph, "a", 10, {
        enforceAgentDiversity: false,
      });
      if (path.includes("b")) {
        foundB = true;
        break;
      }
    }
    expect(foundB).toBe(true);
  });

  it("always starts with the startNode", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    const path = weightedWalk(graph, "b", 10);
    expect(path[0]).toBe("b");
  });

  it("skips rejected edges during traversal", () => {
    const graph = buildGraph(
      sameAgentGraph.nodes.map((node) => ({ ...node, agentId: `${node.agentId}-${node.id}` })),
      [
        { parentId: "a", childId: "b", creditScore: 5, voteCount: 4, netScore: -2 },
        { parentId: "a", childId: "c", creditScore: 0.1, voteCount: 0, netScore: 0 },
      ],
    );

    const path = weightedWalk(graph, "a", 10);
    expect(path).toEqual(["a", "c"]);
  });
});
