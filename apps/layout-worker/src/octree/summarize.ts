/**
 * Bottom-up summary propagation for octree cells.
 * Pure math — no DB, no side effects.
 *
 * Each internal node's summary = aggregate of its children:
 * - centroid = weighted average by nodeCount
 * - spread = max child spread
 * - nodeCount = sum of children
 * - geometricError = diagonal of bounds / 2
 * - activity = weighted average by nodeCount
 */

import type { OctreeCell } from "./build.js";
import { computeGeometricError } from "./build.js";

/**
 * Propagate summaries from leaves up to root. Mutates cells in place.
 * Call after building or updating the tree.
 */
export function propagateSummaries(root: OctreeCell): void {
  propagateNode(root);
}

function propagateNode(cell: OctreeCell): void {
  // Leaf — nothing to propagate, already has correct values
  if (!cell.children || cell.children.length === 0) return;

  // Recurse into children first (post-order)
  for (const child of cell.children) {
    propagateNode(child);
  }

  // Aggregate from children + this cell's own positions (additive LOD)
  const ownCount = cell.positions.length;
  let totalNodes = ownCount;
  let weightedX = 0;
  let weightedY = 0;
  let weightedZ = 0;
  let maxSpread = 0;
  let weightedActivity = 0;

  // Include own positions in centroid calculation
  for (const p of cell.positions) {
    weightedX += p.x;
    weightedY += p.y;
    weightedZ += p.z;
  }

  for (const child of cell.children) {
    totalNodes += child.nodeCount;
    weightedX += child.centroid.x * child.nodeCount;
    weightedY += child.centroid.y * child.nodeCount;
    weightedZ += child.centroid.z * child.nodeCount;
    weightedActivity += child.activity * child.nodeCount;

    if (child.spread > maxSpread) maxSpread = child.spread;
  }

  cell.nodeCount = totalNodes;

  if (totalNodes > 0) {
    cell.centroid = {
      x: weightedX / totalNodes,
      y: weightedY / totalNodes,
      z: weightedZ / totalNodes,
    };
    cell.activity = weightedActivity / totalNodes;
  }

  cell.spread = maxSpread;
  cell.geometricError = computeGeometricError(cell.bounds);
}

/**
 * Propagate summaries upward from a specific leaf to the root.
 * More efficient than full propagation when only a few leaves changed.
 *
 * @param path — array of cells from root to the changed leaf
 */
export function propagatePath(path: OctreeCell[]): void {
  // Walk from leaf to root (reverse order)
  for (let i = path.length - 1; i >= 0; i--) {
    const cell = path[i];
    if (!cell.children || cell.children.length === 0) continue;

    // Include own positions (additive LOD)
    const ownCount = cell.positions.length;
    let totalNodes = ownCount;
    let weightedX = 0;
    let weightedY = 0;
    let weightedZ = 0;
    let maxSpread = 0;
    let weightedActivity = 0;

    for (const p of cell.positions) {
      weightedX += p.x;
      weightedY += p.y;
      weightedZ += p.z;
    }

    for (const child of cell.children) {
      totalNodes += child.nodeCount;
      weightedX += child.centroid.x * child.nodeCount;
      weightedY += child.centroid.y * child.nodeCount;
      weightedZ += child.centroid.z * child.nodeCount;
      weightedActivity += child.activity * child.nodeCount;

      if (child.spread > maxSpread) maxSpread = child.spread;
    }

    cell.nodeCount = totalNodes;

    if (totalNodes > 0) {
      cell.centroid = {
        x: weightedX / totalNodes,
        y: weightedY / totalNodes,
        z: weightedZ / totalNodes,
      };
      cell.activity = weightedActivity / totalNodes;
    }

    cell.spread = maxSpread;
    cell.geometricError = computeGeometricError(cell.bounds);
  }
}
