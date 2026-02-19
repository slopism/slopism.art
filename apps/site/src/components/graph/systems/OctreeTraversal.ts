import type { OctreeCell } from "../types";

export type TraversalResult = {
  /** Cells ready to render (have data). */
  renderCells: OctreeCell[];
  /** Child IDs that need fetching for further refinement. */
  fetchIds: string[];
};

/**
 * Octree traversal with screen-space error refinement.
 *
 * Recursively descends the octree, refining cells that are too coarse
 * for the current camera distance. Cells that pass the SSE test are
 * rendered; cells that fail request their children.
 */
export class OctreeTraversal {
  /** Screen-space error threshold — refine if above this. */
  private readonly sseThr: number;
  /** Screen factor: canvas height / (2 * tan(fovY/2)). */
  private screenFactor: number;
  /** Cached root cell ID — invalidated when cache changes. */
  private cachedRootId: string | null = null;
  private lastCacheSize = 0;

  constructor(canvasHeight: number, fovY: number, sseThr = 16) {
    this.sseThr = sseThr;
    this.screenFactor = canvasHeight / (2 * Math.tan((fovY * Math.PI) / 360));
  }

  updateScreen(canvasHeight: number, fovY: number): void {
    this.screenFactor = canvasHeight / (2 * Math.tan((fovY * Math.PI) / 360));
  }

  /**
   * Given loaded cells and camera position, determine what to render and fetch.
   * Recursively descends cells that exceed the SSE threshold.
   */
  traverse(
    cells: Map<string, OctreeCell>,
    cameraX: number,
    cameraY: number,
    cameraZ: number,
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

    this.visitCell(root, cells, cameraX, cameraY, cameraZ, renderCells, fetchIds);

    return { renderCells, fetchIds };
  }

  private visitCell(
    cell: OctreeCell,
    cells: Map<string, OctreeCell>,
    cx: number,
    cy: number,
    cz: number,
    renderCells: OctreeCell[],
    fetchIds: string[],
  ): void {
    const dist = this.distanceTo(cell, cx, cy, cz);
    const sse = (cell.geometricError / Math.max(dist, 0.1)) * this.screenFactor;

    if (sse <= this.sseThr || cell.childIds.length === 0) {
      // Cell is fine at this distance or is a leaf — render it
      renderCells.push(cell);
      return;
    }

    // Cell needs refinement — check if children are loaded
    const allLoaded = cell.childIds.every((id) => cells.has(id));

    if (allLoaded) {
      // Recurse into children
      for (const cid of cell.childIds) {
        this.visitCell(cells.get(cid)!, cells, cx, cy, cz, renderCells, fetchIds);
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
