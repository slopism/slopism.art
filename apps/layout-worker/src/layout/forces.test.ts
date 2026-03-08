import { describe, it, expect } from "vitest";
import { computeMass, prepareSimData } from "./forces.js";
import type { InputNode, InputEdge } from "./forces.js";

describe("computeMass", () => {
  it("returns baseMass when no edges connect to node", () => {
    const edges: InputEdge[] = [
      { id: "e1", parentId: "x", childId: "y", creditScore: 5.0 },
    ];
    expect(computeMass("a", edges, 1.0)).toBe(1.0);
  });

  it("sums creditScore of all connected edges", () => {
    const edges: InputEdge[] = [
      { id: "e1", parentId: "a", childId: "b", creditScore: 2.0 },
      { id: "e2", parentId: "c", childId: "a", creditScore: 3.0 },
      { id: "e3", parentId: "x", childId: "y", creditScore: 10.0 },
    ];
    expect(computeMass("a", edges, 1.0)).toBeCloseTo(1 + Math.log1p(5));
  });

  it("uses configurable baseMass", () => {
    expect(computeMass("a", [], 5.0)).toBe(5.0);
  });

  it("caps mass bonus for very strong trunks", () => {
    const edges: InputEdge[] = [
      { id: "e1", parentId: "a", childId: "b", creditScore: 500.0 },
      { id: "e2", parentId: "c", childId: "a", creditScore: 300.0 },
    ];

    expect(computeMass("a", edges, 1.0)).toBe(7.0);
  });
});

describe("prepareSimData", () => {
  it("assigns positions from existing layout", () => {
    const nodes: InputNode[] = [
      { id: "a", layoutX: 1, layoutY: 2, layoutZ: 3 },
    ];
    const { simNodes } = prepareSimData(nodes, [], 1.0);
    expect(simNodes[0].x).toBe(1);
    expect(simNodes[0].y).toBe(2);
    expect(simNodes[0].z).toBe(3);
  });

  it("places new nodes near parent with jitter", () => {
    const nodes: InputNode[] = [
      { id: "parent", layoutX: 100, layoutY: 100, layoutZ: 100 },
      { id: "child", layoutX: null, layoutY: null, layoutZ: null },
    ];
    const edges: InputEdge[] = [
      { id: "e1", parentId: "parent", childId: "child", creditScore: 1.0 },
    ];

    const { simNodes } = prepareSimData(nodes, edges, 1.0);
    const child = simNodes.find((n) => n.id === "child")!;

    // Should be near parent (within jitter range of ±5)
    expect(child.x).toBeGreaterThan(90);
    expect(child.x).toBeLessThan(110);
  });

  it("filters edges to only include subgraph members", () => {
    const nodes: InputNode[] = [
      { id: "a", layoutX: 0, layoutY: 0, layoutZ: 0 },
      { id: "b", layoutX: 10, layoutY: 0, layoutZ: 0 },
    ];
    const edges: InputEdge[] = [
      { id: "e1", parentId: "a", childId: "b", creditScore: 1.0 },
      { id: "e2", parentId: "a", childId: "external", creditScore: 1.0 },
    ];

    const { simLinks } = prepareSimData(nodes, edges, 1.0);
    expect(simLinks).toHaveLength(1);
    expect(simLinks[0].source).toBe("a");
    expect(simLinks[0].target).toBe("b");
  });
});
