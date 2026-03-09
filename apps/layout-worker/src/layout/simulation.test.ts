import { describe, it, expect } from "vitest";
import {
  linkDistanceForCredit,
  linkStrengthForCredit,
  simulateSubgraph,
} from "./simulation.js";
import type { InputNode, InputEdge } from "./forces.js";

const defaultConfig = {
  baseMass: 1.0,
  iterations: 100,
  stabilityThreshold: 0.01,
};

const linkDistanceTuning = {
  baseLinkDistance: 72,
  minLinkDistance: 24,
};

const linkStrengthTuning = {
  baseLinkStrength: 0.08,
  maxLinkStrength: 1.8,
};

function dist3d(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

describe("simulateSubgraph", () => {
  it("returns empty map for empty input", () => {
    const result = simulateSubgraph([], [], defaultConfig);
    expect(result.size).toBe(0);
  });

  it("separates disconnected nodes", () => {
    const nodes: InputNode[] = [
      { id: "a", layoutX: null, layoutY: null, layoutZ: null },
      { id: "b", layoutX: null, layoutY: null, layoutZ: null },
    ];
    const result = simulateSubgraph(nodes, [], defaultConfig);

    expect(result.size).toBe(2);
    const a = result.get("a")!;
    const b = result.get("b")!;
    expect(dist3d(a, b)).toBeGreaterThan(0);
  });

  it("pulls connected nodes closer than disconnected ones", () => {
    const nodes: InputNode[] = [
      { id: "a", layoutX: 0, layoutY: 0, layoutZ: 0 },
      { id: "b", layoutX: 60, layoutY: 0, layoutZ: 0 },
      { id: "c", layoutX: -160, layoutY: 0, layoutZ: 0 },
    ];
    const edges: InputEdge[] = [
      { id: "e1", parentId: "a", childId: "b", creditScore: 10.0 },
    ];

    const result = simulateSubgraph(nodes, edges, defaultConfig);
    const a = result.get("a")!;
    const b = result.get("b")!;
    const c = result.get("c")!;

    expect(dist3d(a, b)).toBeLessThan(dist3d(a, c));
  });

  it("preserves relative structure with existing positions", () => {
    const nodes: InputNode[] = [
      { id: "a", layoutX: 0, layoutY: 0, layoutZ: 0 },
      { id: "b", layoutX: 100, layoutY: 0, layoutZ: 0 },
      { id: "c", layoutX: 0, layoutY: 100, layoutZ: 0 },
    ];
    const edges: InputEdge[] = [
      { id: "e1", parentId: "a", childId: "b", creditScore: 0.5 },
      { id: "e2", parentId: "a", childId: "c", creditScore: 0.5 },
    ];

    const result = simulateSubgraph(nodes, edges, defaultConfig);
    // All three should have distinct positions
    expect(result.size).toBe(3);
    const a = result.get("a")!;
    const b = result.get("b")!;
    const c = result.get("c")!;

    expect(dist3d(a, b)).toBeGreaterThan(1);
    expect(dist3d(a, c)).toBeGreaterThan(1);
    expect(dist3d(b, c)).toBeGreaterThan(1);
  });

  it("high-credit edges create stronger attraction", () => {
    const nodes: InputNode[] = [
      { id: "a", layoutX: 0, layoutY: 0, layoutZ: 0 },
      { id: "b", layoutX: 50, layoutY: 0, layoutZ: 0 },
      { id: "c", layoutX: -50, layoutY: 0, layoutZ: 0 },
    ];
    const highEdge: InputEdge[] = [
      { id: "e1", parentId: "a", childId: "b", creditScore: 10.0 },
      { id: "e2", parentId: "a", childId: "c", creditScore: 0.01 },
    ];

    const result = simulateSubgraph(nodes, highEdge, defaultConfig);
    const a = result.get("a")!;
    const b = result.get("b")!;
    const c = result.get("c")!;

    // b (high credit) should be closer to a than c (low credit)
    expect(dist3d(a, b)).toBeLessThan(dist3d(a, c));
  });

  it("shortens strong links without collapsing below a minimum distance floor", () => {
    expect(linkDistanceForCredit(0.01, 10, linkDistanceTuning)).toBeGreaterThan(
      linkDistanceForCredit(10, 10, linkDistanceTuning),
    );
    expect(linkDistanceForCredit(10, 10, linkDistanceTuning)).toBe(24);
    expect(linkDistanceForCredit(100, 10, linkDistanceTuning)).toBe(24);
  });

  it("makes affirmed links much stiffer than weak links", () => {
    expect(linkStrengthForCredit(10, 10, linkStrengthTuning)).toBeGreaterThan(
      linkStrengthForCredit(0.01, 10, linkStrengthTuning) * 10,
    );
  });
});
