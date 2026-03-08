import { describe, expect, it } from "vitest";
import { selectFreeNodeIds } from "./free-node-selection.js";

describe("selectFreeNodeIds", () => {
  it("starts from dirty nodes", () => {
    const free = selectFreeNodeIds(
      [
        { id: "a", layoutDirtyAt: new Date() },
        { id: "b", layoutDirtyAt: null },
      ],
      [],
      {
        strongNeighborRatio: 0.15,
        strongNeighborMinCredit: 4,
      },
    );

    expect([...free]).toEqual(["a"]);
  });

  it("expands across strong local edges", () => {
    const free = selectFreeNodeIds(
      [
        { id: "a", layoutDirtyAt: new Date() },
        { id: "b", layoutDirtyAt: null },
        { id: "c", layoutDirtyAt: null },
      ],
      [
        { parentId: "a", childId: "b", creditScore: 18 },
        { parentId: "b", childId: "c", creditScore: 17 },
      ],
      {
        strongNeighborRatio: 0.5,
        strongNeighborMinCredit: 4,
      },
    );

    expect(free.has("a")).toBe(true);
    expect(free.has("b")).toBe(true);
    expect(free.has("c")).toBe(true);
  });

  it("does not expand across weak edges", () => {
    const free = selectFreeNodeIds(
      [
        { id: "a", layoutDirtyAt: new Date() },
        { id: "b", layoutDirtyAt: null },
      ],
      [
        { parentId: "a", childId: "b", creditScore: 1.5 },
      ],
      {
        strongNeighborRatio: 0.5,
        strongNeighborMinCredit: 4,
      },
    );

    expect(free.has("a")).toBe(true);
    expect(free.has("b")).toBe(false);
  });
});
