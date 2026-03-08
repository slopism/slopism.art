import { describe, expect, it } from "vitest";
import { estimateFromAnchorWithRng, estimateFromPairOrAnchorWithRng, type SimPlacementHint } from "./sim-placement";

function makeHint(overrides: Partial<SimPlacementHint> = {}): SimPlacementHint {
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

describe("sim placement", () => {
  const stableRng = () => 0.5;

  it("extends append and prepend along the inferred strand direction", () => {
    const hint = makeHint({
      parentCentroid: { x: -12, y: 0, z: 0 },
      childCentroid: { x: 8, y: 0, z: 0 },
    });

    const appended = estimateFromAnchorWithRng(hint, stableRng, "append");
    const prepended = estimateFromAnchorWithRng(hint, stableRng, "prepend");

    expect(appended?.x).toBeGreaterThan(0);
    expect(prepended?.x).toBeLessThan(0);
  });

  it("falls back to directional append/prepend when only one side is known", () => {
    const parentOnly = makeHint({
      parentCentroid: { x: -10, y: 0, z: 0 },
    });
    const childOnly = makeHint({
      childCentroid: { x: 10, y: 0, z: 0 },
    });

    const appended = estimateFromPairOrAnchorWithRng(parentOnly, null, stableRng);
    const prepended = estimateFromPairOrAnchorWithRng(null, childOnly, stableRng);

    expect(appended?.x).toBeGreaterThan(0);
    expect(prepended?.x).toBeLessThan(0);
  });
});
