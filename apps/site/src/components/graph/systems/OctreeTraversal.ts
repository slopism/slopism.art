import type { OctreeCell } from "../types";

export type TraversalResult = {
  /** Cells that the traversal visited (for diagnostics). */
  renderCells: OctreeCell[];
  /** Child IDs that need fetching for further refinement. */
  fetchIds: string[];
};

/**
 * Bounds test function — returns true if the bounding box is at least
 * partially inside the camera's view frustum.
 */
export type FrustumTest = (bounds: {
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
}) => boolean;

/**
 * Octree traversal with screen-space error refinement and frustum culling.
 *
 * Only refines cells that are:
 * 1. Inside the camera's view frustum (frustum culling)
 * 2. Too coarse for the current camera distance (SSE test)
 *
 * Cells outside the frustum are NOT fetched — their positions are still
 * rendered by the GPU (it does its own frustum culling), but we don't
 * spend network/CPU on loading their children.
 */
export class OctreeTraversal {
  /** Screen-space error threshold — refine if above this. */
  private readonly sseThr: number;
  /** Screen factor: canvas height / (2 * tan(fovY/2)). */
  private screenFactor: number;
  /** Cached root cell ID — invalidated when cache changes. */
  private cachedRootId: string | null = null;
  private lastCacheSize = 0;

  constructor(canvasHeight: number, fovY: number, sseThr = 300) {
    this.sseThr = sseThr;
    this.screenFactor = canvasHeight / (2 * Math.tan((fovY * Math.PI) / 360));
  }

  updateScreen(canvasHeight: number, fovY: number): void {
    this.screenFactor = canvasHeight / (2 * Math.tan((fovY * Math.PI) / 360));
  }

  /**
   * Given loaded cells, camera position, and frustum test, determine
   * which children to fetch. Only cells inside the frustum are refined.
   */
  traverse(
    cells: Map<string, OctreeCell>,
    cameraX: number,
    cameraY: number,
    cameraZ: number,
    frustumTest?: FrustumTest,
  ): TraversalResult {
    const renderCells: OctreeCell[] = [];
    const fetchIds: string[] = [];

    // Find root — use cached value if cache hasn't changed
    let root: OctreeCell | null = null;
    if (this.cachedRootId && cells.size === this.lastCacheSize) {
      root = cells.get(this.cachedRootId) ?? null;
    }

    if (!root) {
      const childIdSet = new Set<string>();
      for (const cell of cells.values()) {
        for (const cid of cell.childIds) {
          childIdSet.add(cid);
        }
      }
      for (const cell of cells.values()) {
        if (!childIdSet.has(cell.id)) {
          root = cell;
          break;
        }
      }
      this.cachedRootId = root?.id ?? null;
      this.lastCacheSize = cells.size;
    }

    if (!root) {
      renderCells.push(...cells.values());
      return { renderCells, fetchIds };
    }

    this.visitCell(root, cells, cameraX, cameraY, cameraZ, frustumTest, renderCells, fetchIds);

    return { renderCells, fetchIds };
  }

  private visitCell(
    cell: OctreeCell,
    cells: Map<string, OctreeCell>,
    cx: number,
    cy: number,
    cz: number,
    frustumTest: FrustumTest | undefined,
    renderCells: OctreeCell[],
    fetchIds: string[],
  ): void {
    // Frustum culling: skip refinement for cells outside the view.
    // Root is always refined (it contains the whole scene).
    // Already-loaded positions are rendered regardless (GPU handles culling).
    if (frustumTest && cell.level > 0 && !frustumTest(cell.bounds)) {
      renderCells.push(cell);
      return;
    }

    const dist = this.distanceTo(cell, cx, cy, cz);
    const sse = (cell.geometricError / Math.max(dist, 0.1)) * this.screenFactor;

    if (sse <= this.sseThr || cell.childIds.length === 0) {
      // Cell is fine at this distance or is a leaf
      renderCells.push(cell);
      return;
    }

    // Cell needs refinement — check if children are loaded
    const allLoaded = cell.childIds.every((id) => cells.has(id));

    if (allLoaded) {
      // Recurse into children
      for (const cid of cell.childIds) {
        this.visitCell(cells.get(cid)!, cells, cx, cy, cz, frustumTest, renderCells, fetchIds);
      }
    } else {
      // Render this cell while children load
      renderCells.push(cell);
      for (const cid of cell.childIds) {
        if (!cells.has(cid)) {
          fetchIds.push(cid);
        }
      }
    }
  }

  private distanceTo(
    cell: OctreeCell,
    cx: number,
    cy: number,
    cz: number,
  ): number {
    const dx = cell.centroid.x - cx;
    const dy = cell.centroid.y - cy;
    const dz = cell.centroid.z - cz;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
}
