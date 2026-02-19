/**
 * Grid-accelerated boundary detection for octree cell positions.
 *
 * For each position, counts neighbors within adaptive radius R.
 * Bottom 25% by neighbor count = boundary (sparse outer edge).
 * Cells with ≤8 points: all marked as boundary.
 *
 * Pure math — no DB, no side effects.
 */

import type { OctreePosition } from "./build";

/**
 * Detect boundary positions using spatial hash neighbor counting.
 * Returns boolean[] parallel to input — true = boundary position.
 */
export function detectBoundary(
  positions: OctreePosition[],
  cellDiagonal: number,
): boolean[] {
  const n = positions.length;

  // Too few points — mark all as boundary
  if (n <= 8) return new Array(n).fill(true);

  // Adaptive radius: cell diagonal / cbrt(N)
  const R = cellDiagonal / Math.cbrt(n);
  const R2 = R * R;

  // Build spatial hash grid (cell size = R)
  const invR = 1 / R;
  const grid = new Map<number, number[]>();

  for (let i = 0; i < n; i++) {
    const gx = Math.floor(positions[i].x * invR);
    const gy = Math.floor(positions[i].y * invR);
    const gz = Math.floor(positions[i].z * invR);
    const key = hashCell(gx, gy, gz);
    let bucket = grid.get(key);
    if (!bucket) {
      bucket = [];
      grid.set(key, bucket);
    }
    bucket.push(i);
  }

  // Count neighbors within R for each point
  const counts = new Int32Array(n);

  for (let i = 0; i < n; i++) {
    const px = positions[i].x;
    const py = positions[i].y;
    const pz = positions[i].z;
    const gx = Math.floor(px * invR);
    const gy = Math.floor(py * invR);
    const gz = Math.floor(pz * invR);

    let count = 0;

    // Check 3x3x3 neighborhood of grid cells
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = grid.get(hashCell(gx + dx, gy + dy, gz + dz));
          if (!bucket) continue;

          for (const j of bucket) {
            if (j === i) continue;
            const ex = positions[j].x - px;
            const ey = positions[j].y - py;
            const ez = positions[j].z - pz;
            if (ex * ex + ey * ey + ez * ez <= R2) {
              count++;
            }
          }
        }
      }
    }

    counts[i] = count;
  }

  // Find 25th percentile threshold
  const sorted = Array.from(counts).sort((a, b) => a - b);
  const threshold = sorted[Math.floor(n * 0.25)];

  // Bottom 25% = boundary
  const result = new Array<boolean>(n);
  for (let i = 0; i < n; i++) {
    result[i] = counts[i] <= threshold;
  }

  return result;
}

/** Spatial hash: combine grid coords into single number. */
function hashCell(gx: number, gy: number, gz: number): number {
  // Large primes for spatial hashing
  return (gx * 73856093) ^ (gy * 19349663) ^ (gz * 83492791);
}
