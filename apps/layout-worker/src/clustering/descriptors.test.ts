import { describe, it, expect } from "vitest";
import { computeShapeDescriptor, symmetricEigen3x3 } from "./descriptors.js";

describe("computeShapeDescriptor", () => {
  it("returns identity axes and zero spreads for empty input", () => {
    const shape = computeShapeDescriptor([]);
    expect(shape.spreads).toEqual([0, 0, 0]);
    expect(shape.axes.length).toBe(3);
  });

  it("returns zero spreads for a single point", () => {
    const shape = computeShapeDescriptor([{ x: 5, y: 10, z: 15 }]);
    expect(shape.spreads).toEqual([0, 0, 0]);
    expect(shape.centroid).toEqual({ x: 5, y: 10, z: 15 });
  });

  it("returns PCA axes aligned with data spread", () => {
    // 100 points stretched along X axis
    const positions = Array.from({ length: 100 }, (_, i) => ({
      x: i * 10,
      y: Math.random() * 0.1,
      z: Math.random() * 0.1,
    }));
    const shape = computeShapeDescriptor(positions);

    // First principal axis should be roughly along X
    expect(Math.abs(shape.axes[0][0])).toBeGreaterThan(0.9);
    // Spread along X should be much larger than Y or Z
    expect(shape.spreads[0]).toBeGreaterThan(shape.spreads[1] * 5);
  });

  it("detects spread along Y axis", () => {
    const positions = Array.from({ length: 100 }, (_, i) => ({
      x: Math.random() * 0.1,
      y: i * 10,
      z: Math.random() * 0.1,
    }));
    const shape = computeShapeDescriptor(positions);

    // First principal axis should be roughly along Y
    expect(Math.abs(shape.axes[0][1])).toBeGreaterThan(0.9);
    expect(shape.spreads[0]).toBeGreaterThan(shape.spreads[1] * 5);
  });

  it("detects spread along Z axis", () => {
    const positions = Array.from({ length: 100 }, (_, i) => ({
      x: Math.random() * 0.1,
      y: Math.random() * 0.1,
      z: i * 10,
    }));
    const shape = computeShapeDescriptor(positions);

    // First principal axis should be roughly along Z
    expect(Math.abs(shape.axes[0][2])).toBeGreaterThan(0.9);
  });

  it("centroid is the average of all points", () => {
    const positions = [
      { x: 0, y: 0, z: 0 },
      { x: 10, y: 0, z: 0 },
      { x: 0, y: 10, z: 0 },
      { x: 10, y: 10, z: 0 },
    ];
    const shape = computeShapeDescriptor(positions);
    expect(shape.centroid.x).toBeCloseTo(5);
    expect(shape.centroid.y).toBeCloseTo(5);
    expect(shape.centroid.z).toBeCloseTo(0);
  });

  it("spreads are sorted descending", () => {
    const positions = Array.from({ length: 200 }, (_, i) => ({
      x: i * 10,
      y: i * 5,
      z: i * 1,
    }));
    const shape = computeShapeDescriptor(positions);
    expect(shape.spreads[0]).toBeGreaterThanOrEqual(shape.spreads[1]);
    expect(shape.spreads[1]).toBeGreaterThanOrEqual(shape.spreads[2]);
  });
});

describe("symmetricEigen3x3", () => {
  it("computes eigenvalues of identity matrix", () => {
    const { eigenvalues } = symmetricEigen3x3(1, 0, 0, 1, 0, 1);
    for (const ev of eigenvalues) {
      expect(ev).toBeCloseTo(1, 5);
    }
  });

  it("computes eigenvalues of diagonal matrix", () => {
    const { eigenvalues } = symmetricEigen3x3(3, 0, 0, 2, 0, 1);
    const sorted = [...eigenvalues].sort((a, b) => b - a);
    expect(sorted[0]).toBeCloseTo(3, 5);
    expect(sorted[1]).toBeCloseTo(2, 5);
    expect(sorted[2]).toBeCloseTo(1, 5);
  });

  it("produces orthogonal eigenvectors", () => {
    const { eigenvectors } = symmetricEigen3x3(4, 1, 0, 3, 1, 2);

    // Check dot product of each pair is ~0
    for (let i = 0; i < 3; i++) {
      for (let j = i + 1; j < 3; j++) {
        const dot =
          eigenvectors[i][0] * eigenvectors[j][0] +
          eigenvectors[i][1] * eigenvectors[j][1] +
          eigenvectors[i][2] * eigenvectors[j][2];
        expect(Math.abs(dot)).toBeLessThan(0.001);
      }
    }
  });
});
