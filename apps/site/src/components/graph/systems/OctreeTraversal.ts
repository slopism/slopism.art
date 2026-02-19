import type { OctreeCell } from "../types";

export type TraversalResult = {
  /** Cells ready to render (have data). */
  renderCells: OctreeCell[];
  /** Child IDs that need fetching for further refinement. */
  fetchIds: string[];
};

/**
 * Phase 1 octree traversal: renders the root cell and its immediate children.
 *
 * Takes the loaded octree cells and camera distance to decide which cells
 * to render vs which children to request. Uses screen-space error:
 *   screenError = geometricError / distance * screenFactor
 *
 * Full LOD traversal (recursive refinement, LRU eviction) comes in Phase 2.
 */
export class OctreeTraversal {
  /** Screen-space error threshold — refine if above this. */
  private readonly sseThr: number;
  /** Screen factor: canvas height / (2 * tan(fovY/2)). */
  private screenFactor: number;

  constructor(canvasHeight: number, fovY: number, sseThr = 16) {
    this.sseThr = sseThr;
    this.screenFactor = canvasHeight / (2 * Math.tan((fovY * Math.PI) / 360));
  }

  updateScreen(canvasHeight: number, fovY: number): void {
    this.screenFactor = canvasHeight / (2 * Math.tan((fovY * Math.PI) / 360));
  }

  /**
   * Given loaded cells and camera position, determine what to render and fetch.
   * Phase 1: only root + immediate children. No recursive descent yet.
   */
  traverse(
    cells: Map<string, OctreeCell>,
    cameraX: number,
    cameraY: number,
    cameraZ: number,
  ): TraversalResult {
    const renderCells: OctreeCell[] = [];
    const fetchIds: string[] = [];

    // Find root (the cell with no parent — i.e., not referenced as a child)
    const childIdSet = new Set<string>();
    for (const cell of cells.values()) {
      for (const cid of cell.childIds) {
        childIdSet.add(cid);
      }
    }

    let root: OctreeCell | null = null;
    for (const cell of cells.values()) {
      if (!childIdSet.has(cell.id)) {
        root = cell;
        break;
      }
    }

    if (!root) {
      // No root found — render all loaded cells
      renderCells.push(...cells.values());
      return { renderCells, fetchIds };
    }

    // Check if root needs refinement
    const dist = this.distanceTo(root, cameraX, cameraY, cameraZ);
    const sse = (root.geometricError / Math.max(dist, 0.1)) * this.screenFactor;

    if (sse > this.sseThr && root.childIds.length > 0) {
      // Root is too coarse — try to render children instead
      const allChildrenLoaded = root.childIds.every((id) => cells.has(id));

      if (allChildrenLoaded) {
        // Render children, not root
        for (const cid of root.childIds) {
          const child = cells.get(cid)!;
          renderCells.push(child);
        }
      } else {
        // Still waiting for children — render root, request missing children
        renderCells.push(root);
        for (const cid of root.childIds) {
          if (!cells.has(cid)) {
            fetchIds.push(cid);
          }
        }
      }
    } else {
      // Root is fine at this distance
      renderCells.push(root);
    }

    return { renderCells, fetchIds };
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
