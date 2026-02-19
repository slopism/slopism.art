/**
 * Incremental octree update. Pure math — no DB, no side effects.
 *
 * Given a set of nodes whose positions changed, finds the affected cells,
 * updates them, and propagates summaries up. Only touches affected branches.
 *
 * With additive LOD, each point lives in exactly one cell. The update
 * removes a point from its current cell and inserts it into the correct
 * leaf (or an ancestor if it was a sampled point at a higher level).
 */

import type { OctreeCell, OctreeInput, OctreePosition, BuildOptions } from "./build.js";
import { buildOctree, computeCentroid, computeSpread } from "./build.js";
import { propagatePath } from "./summarize.js";

export interface NodeUpdate {
  id: string;
  x: number;
  y: number;
  z: number;
  clusterId: string | null;
}

/**
 * Incrementally update the octree with changed node positions.
 *
 * Strategy:
 * 1. Remove updated nodes from their current cells (any level)
 * 2. Re-insert them into correct leaves based on new positions
 * 3. Propagate summaries up affected branches
 *
 * Returns the set of affected cell IDs (for delta API invalidation).
 */
export function updateOctree(
  root: OctreeCell,
  updates: NodeUpdate[],
  allPoints: OctreeInput[],
  options: BuildOptions,
): Set<string> {
  const affectedCells = new Set<string>();

  // For each update, find and modify the affected cell
  for (const update of updates) {
    const path = findCellWithPosition(root, update.id);

    if (path) {
      // Remove from current cell
      const cell = path[path.length - 1];
      cell.positions = cell.positions.filter((p) => p.id !== update.id);
      affectedCells.add(cell.cellId);

      // Mark all ancestors as affected
      for (const c of path) {
        affectedCells.add(c.cellId);
      }
    }

    // Find the correct leaf for the new position and insert
    const insertPath = findLeafByPosition(root, update.x, update.y, update.z);
    if (insertPath) {
      const targetLeaf = insertPath[insertPath.length - 1];
      targetLeaf.positions.push({
        id: update.id,
        x: update.x,
        y: update.y,
        z: update.z,
        isBoundary: false,
      });
      affectedCells.add(targetLeaf.cellId);

      for (const c of insertPath) {
        affectedCells.add(c.cellId);
      }
    }
  }

  // Rebuild any leaves that exceeded maxPerLeaf after insertions
  rebuildOverflowLeaves(root, allPoints, options, affectedCells);

  // Recalculate leaf summaries for affected leaves
  recalcLeafSummaries(root, affectedCells);

  // Propagate summaries up all affected branches
  const affectedPaths = collectAffectedPaths(root, affectedCells);
  for (const path of affectedPaths) {
    propagatePath(path);
  }

  return affectedCells;
}

/** Find path from root to the cell containing a position with the given ID. */
function findCellWithPosition(
  cell: OctreeCell,
  nodeId: string,
): OctreeCell[] | null {
  if (cell.positions.some((p) => p.id === nodeId)) {
    return [cell];
  }

  if (cell.children) {
    for (const child of cell.children) {
      const path = findCellWithPosition(child, nodeId);
      if (path) return [cell, ...path];
    }
  }

  return null;
}

/** Find path from root to the leaf that would contain a point at (x, y, z). */
function findLeafByPosition(
  cell: OctreeCell,
  x: number,
  y: number,
  z: number,
): OctreeCell[] | null {
  // Check if point is within bounds
  if (
    x < cell.bounds.minX || x > cell.bounds.maxX ||
    y < cell.bounds.minY || y > cell.bounds.maxY ||
    z < cell.bounds.minZ || z > cell.bounds.maxZ
  ) {
    return null;
  }

  // Leaf cell
  if (!cell.children || cell.children.length === 0) {
    return [cell];
  }

  // Find the child that contains this point
  for (const child of cell.children) {
    const path = findLeafByPosition(child, x, y, z);
    if (path) return [cell, ...path];
  }

  // Point is in bounds but no child covers it (empty octant) — add to this cell
  return [cell];
}

/** Rebuild leaves that exceeded maxPerLeaf. */
function rebuildOverflowLeaves(
  cell: OctreeCell,
  allPoints: OctreeInput[],
  options: BuildOptions,
  affectedCells: Set<string>,
): void {
  if (cell.children) {
    for (const child of cell.children) {
      rebuildOverflowLeaves(child, allPoints, options, affectedCells);
    }
    return;
  }

  // Leaf: check if overflow
  if (cell.positions.length <= options.maxPerLeaf) return;

  // Convert positions to OctreeInput for rebuild
  const leafPoints: OctreeInput[] = cell.positions.map((p) => ({
    id: p.id,
    x: p.x,
    y: p.y,
    z: p.z,
    clusterId: null,
  }));

  if (leafPoints.length <= options.maxPerLeaf) return;

  // Rebuild this cell as a subtree
  const subtree = buildOctree(leafPoints, options);

  // Graft the subtree's children onto this cell
  cell.children = subtree.children;
  cell.positions = subtree.positions;
  cell.centroid = subtree.centroid;
  cell.spread = subtree.spread;
  cell.nodeCount = subtree.nodeCount;

  affectedCells.add(cell.cellId);
}

/** Recalculate centroid/spread for affected leaf cells. */
function recalcLeafSummaries(
  cell: OctreeCell,
  affectedCells: Set<string>,
): void {
  if (!affectedCells.has(cell.cellId)) return;

  if (cell.children) {
    for (const child of cell.children) {
      recalcLeafSummaries(child, affectedCells);
    }
    return;
  }

  // Leaf: recalculate from positions
  if (cell.positions.length === 0) {
    cell.nodeCount = 0;
    return;
  }

  const points: OctreeInput[] = cell.positions.map((p) => ({
    id: p.id,
    x: p.x,
    y: p.y,
    z: p.z,
    clusterId: null,
  }));

  cell.centroid = computeCentroid(points);
  cell.spread = computeSpread(points, cell.centroid);
  cell.nodeCount = cell.positions.length;
}

/** Collect unique root-to-leaf paths that pass through affected cells. */
function collectAffectedPaths(
  root: OctreeCell,
  affectedCells: Set<string>,
): OctreeCell[][] {
  const paths: OctreeCell[][] = [];

  function walk(cell: OctreeCell, currentPath: OctreeCell[]): void {
    const path = [...currentPath, cell];

    if (!cell.children || cell.children.length === 0) {
      // Leaf — include path if any cell is affected
      if (path.some((c) => affectedCells.has(c.cellId))) {
        paths.push(path);
      }
      return;
    }

    for (const child of cell.children) {
      if (affectedCells.has(child.cellId)) {
        walk(child, path);
      }
    }
  }

  walk(root, []);
  return paths;
}
