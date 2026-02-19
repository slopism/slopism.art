import { describe, it, expect } from "vitest";
import {
  buildOctree,
  computeBounds,
  computeCentroid,
  computeSpread,
  computeGeometricError,
} from "./build.js";
import type { OctreeInput, OctreeCell } from "./build.js";

describe("buildOctree", () => {
  it("creates a leaf for small point sets", () => {
    const points: OctreeInput[] = [
      { id: "a", x: 0, y: 0, z: 0, clusterId: null },
      { id: "b", x: 10, y: 0, z: 0, clusterId: null },
    ];
    const tree = buildOctree(points, { maxPerLeaf: 1000 });

    expect(tree.children).toBeNull();
    expect(tree.nodeCount).toBe(2);
    expect(tree.positions.map((p) => p.id)).toContain("a");
    expect(tree.positions.map((p) => p.id)).toContain("b");
  });

  it("subdivides dense cells", () => {
    const points: OctreeInput[] = Array.from({ length: 5000 }, (_, i) => ({
      id: `n${i}`,
      x: Math.random() * 10,
      y: Math.random() * 10,
      z: Math.random() * 10,
      clusterId: null,
    }));
    const tree = buildOctree(points, { maxPerLeaf: 1000 });

    // Root should have children (5000 > 1000)
    expect(tree.children).not.toBeNull();
    expect(tree.children!.length).toBeGreaterThan(0);
    expect(tree.children!.length).toBeLessThanOrEqual(8);
  });

  it("propagates centroid to root correctly", () => {
    const points: OctreeInput[] = [
      { id: "a", x: 0, y: 0, z: 0, clusterId: null },
      { id: "b", x: 10, y: 0, z: 0, clusterId: null },
    ];
    const tree = buildOctree(points, { maxPerLeaf: 1000 });
    expect(tree.centroid.x).toBeCloseTo(5);
    expect(tree.centroid.y).toBeCloseTo(0);
  });

  it("preserves all positions across all cells (additive LOD)", () => {
    const n = 3000;
    const points: OctreeInput[] = Array.from({ length: n }, (_, i) => ({
      id: `n${i}`,
      x: Math.random() * 100,
      y: Math.random() * 100,
      z: Math.random() * 100,
      clusterId: null,
    }));
    const tree = buildOctree(points, { maxPerLeaf: 500, sampleBudget: 200 });

    // Collect all position IDs from ALL cells (not just leaves)
    const allIds = new Set<string>();
    function collectIds(cell: OctreeCell): void {
      for (const p of cell.positions) allIds.add(p.id);
      if (cell.children) {
        for (const child of cell.children) collectIds(child);
      }
    }
    collectIds(tree);

    // Union of all cells = full dataset, no duplicates
    expect(allIds.size).toBe(n);
    expect(tree.nodeCount).toBe(n);
  });

  it("internal cells have sampled positions (additive)", () => {
    const n = 5000;
    const points: OctreeInput[] = Array.from({ length: n }, (_, i) => ({
      id: `n${i}`,
      x: Math.random() * 100,
      y: Math.random() * 100,
      z: Math.random() * 100,
      clusterId: null,
    }));
    const tree = buildOctree(points, { maxPerLeaf: 500, sampleBudget: 200 });

    // Root is internal (5000 > 500), should have sampled positions
    expect(tree.children).not.toBeNull();
    expect(tree.positions.length).toBeGreaterThan(0);
    expect(tree.positions.length).toBeLessThanOrEqual(200);
  });

  it("no duplicate IDs across cells", () => {
    const n = 3000;
    const points: OctreeInput[] = Array.from({ length: n }, (_, i) => ({
      id: `n${i}`,
      x: Math.random() * 100,
      y: Math.random() * 100,
      z: Math.random() * 100,
      clusterId: null,
    }));
    const tree = buildOctree(points, { maxPerLeaf: 500, sampleBudget: 200 });

    const allIds: string[] = [];
    function collectIds(cell: OctreeCell): void {
      for (const p of cell.positions) allIds.push(p.id);
      if (cell.children) {
        for (const child of cell.children) collectIds(child);
      }
    }
    collectIds(tree);

    const uniqueIds = new Set(allIds);
    expect(uniqueIds.size).toBe(allIds.length);
  });

  it("handles empty input", () => {
    const tree = buildOctree([], { maxPerLeaf: 1000 });
    expect(tree.nodeCount).toBe(0);
    expect(tree.children).toBeNull();
  });

  it("respects maxDepth", () => {
    // All points at the same position — would subdivide infinitely without depth limit
    const points: OctreeInput[] = Array.from({ length: 5000 }, (_, i) => ({
      id: `n${i}`,
      x: 5,
      y: 5,
      z: 5,
      clusterId: null,
    }));
    const tree = buildOctree(points, { maxPerLeaf: 100, maxDepth: 3 });

    // Should not go deeper than 3 levels
    function maxLevel(cell: OctreeCell): number {
      if (!cell.children) return cell.level;
      return Math.max(...cell.children.map(maxLevel));
    }
    expect(maxLevel(tree)).toBeLessThanOrEqual(3);
  });

  it("leaf cells have at most maxPerLeaf positions", () => {
    const points: OctreeInput[] = Array.from({ length: 8000 }, (_, i) => ({
      id: `n${i}`,
      x: Math.random() * 100,
      y: Math.random() * 100,
      z: Math.random() * 100,
      clusterId: null,
    }));
    const tree = buildOctree(points, { maxPerLeaf: 1000, maxDepth: 8, sampleBudget: 200 });

    function checkLeaves(cell: OctreeCell): void {
      if (!cell.children || cell.children.length === 0) {
        // Leaf — should have at most maxPerLeaf unless at maxDepth
        if (cell.level < 8) {
          expect(cell.positions.length).toBeLessThanOrEqual(1000);
        }
      } else {
        for (const child of cell.children) checkLeaves(child);
      }
    }
    checkLeaves(tree);
  });
});

describe("computeBounds", () => {
  it("computes tight bounding box", () => {
    const points: OctreeInput[] = [
      { id: "a", x: -5, y: 0, z: 10, clusterId: null },
      { id: "b", x: 15, y: -3, z: 0, clusterId: null },
    ];
    const bounds = computeBounds(points);
    expect(bounds.minX).toBe(-5);
    expect(bounds.maxX).toBe(15);
    expect(bounds.minY).toBe(-3);
    expect(bounds.maxY).toBe(0);
    expect(bounds.minZ).toBe(0);
    expect(bounds.maxZ).toBe(10);
  });
});

describe("computeCentroid", () => {
  it("returns average of all points", () => {
    const points: OctreeInput[] = [
      { id: "a", x: 0, y: 0, z: 0, clusterId: null },
      { id: "b", x: 10, y: 20, z: 30, clusterId: null },
    ];
    const c = computeCentroid(points);
    expect(c.x).toBeCloseTo(5);
    expect(c.y).toBeCloseTo(10);
    expect(c.z).toBeCloseTo(15);
  });
});

describe("computeSpread", () => {
  it("returns max distance from centroid", () => {
    const points: OctreeInput[] = [
      { id: "a", x: 0, y: 0, z: 0, clusterId: null },
      { id: "b", x: 10, y: 0, z: 0, clusterId: null },
    ];
    const centroid = { x: 5, y: 0, z: 0 };
    expect(computeSpread(points, centroid)).toBeCloseTo(5);
  });
});

describe("computeGeometricError", () => {
  it("returns half diagonal of bounds", () => {
    const error = computeGeometricError({
      minX: 0, minY: 0, minZ: 0,
      maxX: 10, maxY: 10, maxZ: 10,
    });
    // Diagonal = sqrt(300) ≈ 17.32, half ≈ 8.66
    expect(error).toBeCloseTo(Math.sqrt(300) / 2);
  });
});
