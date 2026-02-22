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
 * Octree traversal with foveated refinement.
 *
 * Refinement is biased by the camera's approach direction relative to
 * the orbit pivot. Cells on the camera's side of the pivot refine
 * normally. Cells on the opposite side get a much higher SSE threshold,
 * so they stay coarse. This focuses network/CPU on what you're
 * actually zooming toward.
 *
 * Three gates before a cell refines:
 * 1. Frustum test — outside the view? skip entirely
 * 2. Hemisphere test — opposite side of pivot? multiply SSE threshold
 * 3. SSE test — still too coarse for the (adjusted) threshold? refine
 */
export class OctreeTraversal {
  /** Base screen-space error threshold. */
  private readonly sseThr: number;
  /** Screen factor: canvas height / (2 * tan(fovY/2)). */
  private screenFactor: number;
  /** Cached root cell ID — invalidated when cache changes. */
  private cachedRootId: string | null = null;
  private lastCacheSize = 0;

  constructor(canvasHeight: number, fovY: number, sseThr = 220) {
    this.sseThr = sseThr;
    this.screenFactor = canvasHeight / (2 * Math.tan((fovY * Math.PI) / 360));
  }

  updateScreen(canvasHeight: number, fovY: number): void {
    this.screenFactor = canvasHeight / (2 * Math.tan((fovY * Math.PI) / 360));
  }

  /**
   * Traverse the octree with foveated refinement.
   *
   * @param pivotX/Y/Z — the orbit target (center point the camera orbits).
   *   Used to compute which hemisphere each cell is in.
   */
  traverse(
    cells: Map<string, OctreeCell>,
    cameraX: number,
    cameraY: number,
    cameraZ: number,
    frustumTest?: FrustumTest,
    pivotX = 0,
    pivotY = 0,
    pivotZ = 0,
  ): TraversalResult {
    const renderCells: OctreeCell[] = [];
    const fetchIds: string[] = [];

    // Find root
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

    // Precompute: direction from pivot to camera (normalized).
    // Cells whose (pivot→cell) direction aligns with this get priority.
    const pcx = cameraX - pivotX;
    const pcy = cameraY - pivotY;
    const pcz = cameraZ - pivotZ;
    const pcLen = Math.sqrt(pcx * pcx + pcy * pcy + pcz * pcz);
    // Normalized pivot-to-camera direction (or zero if camera is at pivot)
    const dirX = pcLen > 0.1 ? pcx / pcLen : 0;
    const dirY = pcLen > 0.1 ? pcy / pcLen : 0;
    const dirZ = pcLen > 0.1 ? pcz / pcLen : 0;

    this.visitCell(
      root, cells, cameraX, cameraY, cameraZ,
      frustumTest, renderCells, fetchIds,
      pivotX, pivotY, pivotZ, dirX, dirY, dirZ,
    );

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
    pivotX: number,
    pivotY: number,
    pivotZ: number,
    dirX: number,
    dirY: number,
    dirZ: number,
  ): void {
    // Gate 1: Frustum culling (skip refinement for off-screen cells)
    if (frustumTest && cell.level > 0 && !frustumTest(cell.bounds)) {
      renderCells.push(cell);
      return;
    }

    // Gate 2: Hemisphere bias — how aligned is this cell with the
    // camera's approach direction relative to the pivot?
    //
    // dot = 1.0 → cell is on the camera's side of the pivot (refine)
    // dot = 0.0 → cell is perpendicular (moderate penalty)
    // dot = -1.0 → cell is on the far side (heavy penalty)
    //
    // Threshold multiplier:
    //   same side (dot >= 0): 1.0 (no penalty)
    //   opposite side (dot < 0): 1.0 + |dot| * 2.2 → up to 3.2x threshold
    //
    // This means far-side cells need 3.2x the SSE to trigger refinement.
    let thresholdMultiplier = 1.0;
    if (cell.level > 0) {
      const cellDx = cell.centroid.x - pivotX;
      const cellDy = cell.centroid.y - pivotY;
      const cellDz = cell.centroid.z - pivotZ;
      const dot = cellDx * dirX + cellDy * dirY + cellDz * dirZ;
      if (dot < 0) {
        // Opposite side of pivot — suppress refinement
        const cellDist = Math.sqrt(cellDx * cellDx + cellDy * cellDy + cellDz * cellDz);
        const normDot = cellDist > 0.1 ? dot / cellDist : 0;
        // normDot ranges from -1 (directly behind) to 0 (perpendicular)
        thresholdMultiplier = 1.0 + Math.abs(normDot) * 2.2;
      }
    }

    const dist = this.distanceTo(cell, cx, cy, cz);
    const sse = (cell.geometricError / Math.max(dist, 0.1)) * this.screenFactor;
    const adjustedThreshold = this.sseThr * thresholdMultiplier;

    if (sse <= adjustedThreshold || cell.childIds.length === 0) {
      renderCells.push(cell);
      return;
    }

    // Cell needs refinement — check if children are loaded
    const allLoaded = cell.childIds.every((id) => cells.has(id));

    if (allLoaded) {
      for (const cid of cell.childIds) {
        this.visitCell(
          cells.get(cid)!, cells, cx, cy, cz,
          frustumTest, renderCells, fetchIds,
          pivotX, pivotY, pivotZ, dirX, dirY, dirZ,
        );
      }
    } else {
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
