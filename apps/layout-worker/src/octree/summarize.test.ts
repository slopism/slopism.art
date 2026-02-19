import { describe, it, expect } from "vitest";
import { propagateSummaries, propagatePath } from "./summarize.js";
import { buildOctree } from "./build.js";
import type { OctreeCell, OctreeInput } from "./build.js";

function makeLeaf(
  cellId: string,
  level: number,
  centroid: { x: number; y: number; z: number },
  nodeCount: number,
  activity: number,
): OctreeCell {
  return {
    cellId,
    level,
    bounds: {
      minX: centroid.x - 5,
      minY: centroid.y - 5,
      minZ: centroid.z - 5,
      maxX: centroid.x + 5,
      maxY: centroid.y + 5,
      maxZ: centroid.z + 5,
    },
    centroid,
    spread: 5,
    nodeCount,
    geometricError: 8.66,
    positions: [],
    children: null,
    activity,
  };
}

describe("propagateSummaries", () => {
  it("aggregates children into parent", () => {
    const child1 = makeLeaf("root-0", 1, { x: 0, y: 0, z: 0 }, 100, 0.5);
    const child2 = makeLeaf("root-1", 1, { x: 10, y: 0, z: 0 }, 200, 0.8);

    const root: OctreeCell = {
      cellId: "root",
      level: 0,
      bounds: { minX: -5, minY: -5, minZ: -5, maxX: 15, maxY: 5, maxZ: 5 },
      centroid: { x: 0, y: 0, z: 0 },
      spread: 0,
      nodeCount: 0,
      geometricError: 0,
      positions: [],
      children: [child1, child2],
      activity: 0,
    };

    propagateSummaries(root);

    // Centroid = weighted avg: (0*100 + 10*200) / 300 = 6.67
    expect(root.centroid.x).toBeCloseTo(20 / 3);
    expect(root.nodeCount).toBe(300);
    expect(root.spread).toBe(5); // max of children
    // Activity = weighted avg: (0.5*100 + 0.8*200) / 300 = 0.7
    expect(root.activity).toBeCloseTo(0.7);
  });

  it("propagates through multiple levels", () => {
    const points: OctreeInput[] = Array.from({ length: 3000 }, (_, i) => ({
      id: `n${i}`,
      x: Math.random() * 100,
      y: Math.random() * 100,
      z: Math.random() * 100,
      clusterId: null,
    }));
    const tree = buildOctree(points, { maxPerLeaf: 500 });

    // Mutate a leaf's activity
    function findLeaf(cell: OctreeCell): OctreeCell | null {
      if (!cell.children) return cell;
      return findLeaf(cell.children[0]);
    }
    const leaf = findLeaf(tree);
    if (leaf) leaf.activity = 1.0;

    propagateSummaries(tree);

    // Root should have the total node count
    expect(tree.nodeCount).toBe(3000);
    // Root activity should be > 0 since we set a leaf to 1.0
    expect(tree.activity).toBeGreaterThan(0);
  });

  it("handles single-level tree (leaf root)", () => {
    const root = makeLeaf("root", 0, { x: 5, y: 5, z: 5 }, 10, 0.5);
    propagateSummaries(root);
    // Should not modify the leaf
    expect(root.nodeCount).toBe(10);
    expect(root.activity).toBe(0.5);
  });
});

describe("propagatePath", () => {
  it("updates only ancestors in the path", () => {
    const child1 = makeLeaf("root-0", 1, { x: 0, y: 0, z: 0 }, 100, 0.5);
    const child2 = makeLeaf("root-1", 1, { x: 10, y: 0, z: 0 }, 200, 0.8);

    const root: OctreeCell = {
      cellId: "root",
      level: 0,
      bounds: { minX: -5, minY: -5, minZ: -5, maxX: 15, maxY: 5, maxZ: 5 },
      centroid: { x: 0, y: 0, z: 0 },
      spread: 0,
      nodeCount: 0,
      geometricError: 0,
      positions: [],
      children: [child1, child2],
      activity: 0,
    };

    // Change child1 and propagate
    child1.nodeCount = 300;
    child1.activity = 1.0;

    propagatePath([root, child1]);

    expect(root.nodeCount).toBe(500); // 300 + 200
    expect(root.activity).toBeCloseTo((1.0 * 300 + 0.8 * 200) / 500);
  });
});
