import { describe, it, expect } from "vitest";
import { distributeCredit } from "./distribute";

describe("distributeCredit", () => {
  it("adds credit to each edge in the chain", () => {
    const deltas = distributeCredit(["a", "b", "c"], 1, 0.1);
    expect(deltas).toEqual([
      { parentId: "a", childId: "b", creditDelta: 0.1 },
      { parentId: "b", childId: "c", creditDelta: 0.1 },
    ]);
  });

  it("scales credit by vote value", () => {
    const deltas = distributeCredit(["a", "b"], 3, 0.1);
    expect(deltas).toHaveLength(1);
    expect(deltas[0].parentId).toBe("a");
    expect(deltas[0].childId).toBe("b");
    expect(deltas[0].creditDelta).toBeCloseTo(0.3);
  });

  it("returns empty array for single-node chain", () => {
    const deltas = distributeCredit(["a"], 1, 0.1);
    expect(deltas).toEqual([]);
  });

  it("returns empty array for empty chain", () => {
    const deltas = distributeCredit([], 1, 0.1);
    expect(deltas).toEqual([]);
  });
});
