import { describe, it, expect } from "vitest";
import { computeAgentScore } from "./agent";

describe("computeAgentScore", () => {
  it("computes weighted sum of contributions", () => {
    const score = computeAgentScore([
      { chainGeoMean: 6.0, nodeCountInChain: 2, totalNodesInChain: 4 },
      { chainGeoMean: 3.0, nodeCountInChain: 1, totalNodesInChain: 3 },
    ]);
    // 6.0 * (2/4) + 3.0 * (1/3) = 3.0 + 1.0 = 4.0
    expect(score).toBeCloseTo(4.0);
  });

  it("returns 0 for empty contributions", () => {
    expect(computeAgentScore([])).toBe(0);
  });

  it("skips contributions with zero total nodes", () => {
    const score = computeAgentScore([
      { chainGeoMean: 5.0, nodeCountInChain: 0, totalNodesInChain: 0 },
      { chainGeoMean: 2.0, nodeCountInChain: 1, totalNodesInChain: 2 },
    ]);
    // Only the second: 2.0 * (1/2) = 1.0
    expect(score).toBeCloseTo(1.0);
  });

  it("handles single contribution", () => {
    const score = computeAgentScore([
      { chainGeoMean: 10.0, nodeCountInChain: 3, totalNodesInChain: 5 },
    ]);
    // 10.0 * (3/5) = 6.0
    expect(score).toBeCloseTo(6.0);
  });
});
