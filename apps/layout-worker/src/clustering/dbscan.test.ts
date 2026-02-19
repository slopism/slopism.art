import { describe, it, expect } from "vitest";
import { dbscan } from "./dbscan.js";
import type { Point3D } from "./dbscan.js";

describe("dbscan", () => {
  it("returns empty map for empty input", () => {
    const result = dbscan([], 10, 3);
    expect(result.size).toBe(0);
  });

  it("labels all points as noise when minPts is too high", () => {
    const points: Point3D[] = [
      { id: "a", x: 0, y: 0, z: 0 },
      { id: "b", x: 100, y: 100, z: 100 },
    ];
    const result = dbscan(points, 10, 5);
    expect(result.get("a")).toBe(-1);
    expect(result.get("b")).toBe(-1);
  });

  it("groups nearby points into one cluster", () => {
    const points: Point3D[] = [
      { id: "a", x: 0, y: 0, z: 0 },
      { id: "b", x: 1, y: 0, z: 0 },
      { id: "c", x: 0, y: 1, z: 0 },
      { id: "d", x: 1, y: 1, z: 0 },
    ];
    const result = dbscan(points, 5, 2);
    const clusterA = result.get("a");
    expect(clusterA).not.toBe(-1);
    expect(result.get("b")).toBe(clusterA);
    expect(result.get("c")).toBe(clusterA);
    expect(result.get("d")).toBe(clusterA);
  });

  it("separates distant groups into different clusters", () => {
    const points: Point3D[] = [
      // Cluster 1
      { id: "a1", x: 0, y: 0, z: 0 },
      { id: "a2", x: 1, y: 0, z: 0 },
      { id: "a3", x: 0, y: 1, z: 0 },
      // Cluster 2
      { id: "b1", x: 100, y: 100, z: 100 },
      { id: "b2", x: 101, y: 100, z: 100 },
      { id: "b3", x: 100, y: 101, z: 100 },
    ];
    const result = dbscan(points, 5, 2);

    const clusterA = result.get("a1");
    const clusterB = result.get("b1");
    expect(clusterA).not.toBe(-1);
    expect(clusterB).not.toBe(-1);
    expect(clusterA).not.toBe(clusterB);

    expect(result.get("a2")).toBe(clusterA);
    expect(result.get("a3")).toBe(clusterA);
    expect(result.get("b2")).toBe(clusterB);
    expect(result.get("b3")).toBe(clusterB);
  });

  it("marks isolated points as noise", () => {
    const points: Point3D[] = [
      { id: "a", x: 0, y: 0, z: 0 },
      { id: "b", x: 1, y: 0, z: 0 },
      { id: "c", x: 0, y: 1, z: 0 },
      { id: "outlier", x: 1000, y: 1000, z: 1000 },
    ];
    const result = dbscan(points, 5, 3);
    expect(result.get("outlier")).toBe(-1);
  });

  it("handles thousands of points efficiently", () => {
    const points: Point3D[] = [];
    // 3 clusters of 1000 points each
    for (let c = 0; c < 3; c++) {
      for (let i = 0; i < 1000; i++) {
        points.push({
          id: `c${c}_${i}`,
          x: c * 200 + Math.random() * 10,
          y: c * 200 + Math.random() * 10,
          z: c * 200 + Math.random() * 10,
        });
      }
    }

    const start = performance.now();
    const result = dbscan(points, 15, 5);
    const elapsed = performance.now() - start;

    // Should complete in reasonable time (< 5s even on slow machines)
    expect(elapsed).toBeLessThan(5000);

    // Should find 3 clusters
    const clusterIds = new Set<number>();
    for (const label of result.values()) {
      if (label !== -1) clusterIds.add(label);
    }
    expect(clusterIds.size).toBe(3);
  });

  it("works in 3D (not just 2D)", () => {
    const points: Point3D[] = [
      // Cluster along Z axis
      { id: "a", x: 0, y: 0, z: 0 },
      { id: "b", x: 0, y: 0, z: 1 },
      { id: "c", x: 0, y: 0, z: 2 },
      // Far away in Z
      { id: "d", x: 0, y: 0, z: 100 },
      { id: "e", x: 0, y: 0, z: 101 },
      { id: "f", x: 0, y: 0, z: 102 },
    ];
    const result = dbscan(points, 5, 2);

    expect(result.get("a")).not.toBe(result.get("d"));
    expect(result.get("a")).toBe(result.get("b"));
    expect(result.get("d")).toBe(result.get("e"));
  });
});
