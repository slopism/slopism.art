import { describe, expect, it, vi, afterEach } from "vitest";
import { estimateFromAnchor, estimateFromPairOrAnchor, type PlacementHint } from "./provisional-position";

function makeHint(overrides: Partial<PlacementHint> = {}): PlacementHint {
  return {
    layoutX: 0,
    layoutY: 0,
    layoutZ: 0,
    connectedness: 4,
    parentCentroid: null,
    childCentroid: null,
    ...overrides,
  };
}

describe("provisional placement", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("pushes append forward along the local strand direction", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const hint = makeHint({
      parentCentroid: { x: -12, y: 0, z: 0 },
      childCentroid: { x: 8, y: 0, z: 0 },
    });

    const appended = estimateFromAnchor(hint, "append");
    const prepended = estimateFromAnchor(hint, "prepend");

    expect(appended?.x).toBeGreaterThan(0);
    expect(prepended?.x).toBeLessThan(0);
    expect(appended?.y).toBeCloseTo(0);
    expect(prepended?.y).toBeCloseTo(0);
  });

  it("uses directional append/prepend when only one side is known", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const parentOnly = makeHint({
      parentCentroid: { x: -10, y: 0, z: 0 },
    });
    const childOnly = makeHint({
      childCentroid: { x: 10, y: 0, z: 0 },
    });

    const appended = estimateFromPairOrAnchor(parentOnly, null);
    const prepended = estimateFromPairOrAnchor(null, childOnly);

    expect(appended?.x).toBeGreaterThan(0);
    expect(prepended?.x).toBeLessThan(0);
  });
});
