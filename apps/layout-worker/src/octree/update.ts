/**
 * Incremental octree update. Pure math — no DB, no side effects.
 *
 * Given a set of nodes whose positions changed, finds the affected leaves,
 * updates them, and propagates summaries up. Only touches affected branches.
 */

import type { OctreeCell, OctreeInput, BuildOptions } from "./build.js";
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
 * 1. Remove updated nodes from their current leaves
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
  const updateMap = new Map(updates.map((u) => [u.id, u]));

  // For each update, find and modify the affected leaf
  for (const update of updates) {
    const path = findLeafPath(root, update.id);

    if (path) {
      // Remove from current leaf
      const leaf = path[path.length - 1];
      leaf.nodeIds = leaf.nodeIds.filter((id) => id !== update.id);
      affectedCells.add(leaf.cellId);

      // Mark all ancestors as affected
      for (const cell of path) {
        affectedCells.add(cell.cellId);
      }
    }

    // Find the correct leaf for the new position and insert
    const insertPath = findLeafByPosition(root, update.x, update.y, update.z);
    if (insertPath) {
      const targetLeaf = insertPath[insertPath.length - 1];
      targetLeaf.nodeIds.push(update.id);
      affectedCells.add(targetLeaf.cellId);

      for (const cell of insertPath) {
        affectedCells.add(cell.cellId);
      }
    }
  }

  // Rebuild any leaves that exceeded maxPerLeaf after insertions
  rebuildOverflowLeaves(root, allPoints, options, affectedCells);

  // Recalculate leaf summaries for affected leaves
  recalcLeafSummaries(root, allPoints, updateMap, affectedCells);

  // Propagate summaries up all affected branches
  const affectedPaths = collectAffectedPaths(root, affectedCells);
  for (const path of affectedPaths) {
    propagatePath(path);
  }

  return affectedCells;
}

/** Find path from root to the leaf containing the given node ID. */
function findLeafPath(
  cell: OctreeCell,
  nodeId: string,
): OctreeCell[] | null {
  if (cell.nodeIds.includes(nodeId)) {
    return [cell];
  }

  if (cell.children) {
    for (const child of cell.children) {
      const path = findLeafPath(child, nodeId);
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
  if (cell.nodeIds.length <= options.maxPerLeaf) return;

  // Get the actual point data for nodes in this leaf
  const pointMap = new Map(allPoints.map((p) => [p.id, p]));
  const leafPoints = cell.nodeIds
    .map((id) => pointMap.get(id))
    .filter((p): p is OctreeInput => p !== undefined);

  if (leafPoints.length <= options.maxPerLeaf) return;

  // Rebuild this cell as a subtree
  const subtree = buildOctree(leafPoints, options);

  // Graft the subtree's children onto this cell
  cell.children = subtree.children;
  cell.nodeIds = subtree.nodeIds;
  cell.centroid = subtree.centroid;
  cell.spread = subtree.spread;
  cell.nodeCount = subtree.nodeCount;

  affectedCells.add(cell.cellId);
}

/** Recalculate centroid/spread for affected leaf cells. */
function recalcLeafSummaries(
  cell: OctreeCell,
  allPoints: OctreeInput[],
  updateMap: Map<string, NodeUpdate>,
  affectedCells: Set<string>,
): void {
  if (!affectedCells.has(cell.cellId)) return;

  if (cell.children) {
    for (const child of cell.children) {
      recalcLeafSummaries(child, allPoints, updateMap, affectedCells);
    }
    return;
  }

  // Leaf: recalculate from actual positions
  if (cell.nodeIds.length === 0) {
    cell.nodeCount = 0;
    return;
  }

  const pointMap = new Map(allPoints.map((p) => [p.id, p]));
  const leafPoints: OctreeInput[] = [];

  for (const id of cell.nodeIds) {
    const update = updateMap.get(id);
    if (update) {
      leafPoints.push(update);
    } else {
      const existing = pointMap.get(id);
      if (existing) leafPoints.push(existing);
    }
  }

  if (leafPoints.length > 0) {
    cell.centroid = computeCentroid(leafPoints);
    cell.spread = computeSpread(leafPoints, cell.centroid);
  }

  cell.nodeCount = cell.nodeIds.length;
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
