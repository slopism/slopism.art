/**
 * Adaptive-depth octree builder with additive LOD (Potree-style).
 *
 * Each point exists in exactly ONE cell. Internal cells sample a budget
 * of well-distributed points; remaining points are passed to children.
 * Rendering is additive: all loaded levels are shown simultaneously.
 * Union of all cells = full dataset without duplicates.
 *
 * Pure math — no DB, no side effects.
 */

import { detectBoundary } from "./boundary";

export interface OctreeInput {
  id: string;
  x: number;
  y: number;
  z: number;
  clusterId: string | null;
}

export interface OctreePosition {
  id: string;
  x: number;
  y: number;
  z: number;
  isBoundary: boolean;
}

export interface Bounds {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface OctreeCell {
  /** Unique cell ID (path-based, e.g. "root", "root-3", "root-3-7") */
  cellId: string;
  level: number;
  bounds: Bounds;
  centroid: { x: number; y: number; z: number };
  spread: number;
  /** Total nodes in this cell's subtree (including children). */
  nodeCount: number;
  geometricError: number;
  /**
   * Positions owned by THIS cell (additive LOD).
   * Internal cells: sampled subset. Leaf cells: all remaining points.
   * Union of all cells' positions = full dataset.
   */
  positions: OctreePosition[];
  /** Child cells (null for leaf cells) */
  children: OctreeCell[] | null;
  /** Average activity placeholder */
  activity: number;
}

export interface BuildOptions {
  maxPerLeaf: number;
  maxDepth?: number;
  /** Points sampled per internal cell for additive LOD. Default 500. */
  sampleBudget?: number;
}

function emptyCell(cellId: string, level: number): OctreeCell {
  return {
    cellId,
    level,
    bounds: { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 },
    centroid: { x: 0, y: 0, z: 0 },
    spread: 0,
    nodeCount: 0,
    geometricError: 0,
    positions: [],
    children: null,
    activity: 0,
  };
}

/**
 * Build an adaptive-depth octree with additive point sampling.
 *
 * Each internal cell keeps a budget of well-distributed points.
 * Remaining points are passed to children. Leaf cells store everything
 * that's left. The union of all cells = the full input set.
 */
export function buildOctree(
  points: OctreeInput[],
  options: BuildOptions,
): OctreeCell {
  // Filter out points with NaN/Infinity/extreme coordinates (safety net).
  // Legit layout spread is ~500 units; 1e4 gives 20x headroom.
  const sane = points.filter(
    (p) =>
      Number.isFinite(p.x) &&
      Number.isFinite(p.y) &&
      Number.isFinite(p.z) &&
      Math.abs(p.x) < 1e4 &&
      Math.abs(p.y) < 1e4 &&
      Math.abs(p.z) < 1e4,
  );
  if (sane.length < points.length) {
    console.warn(
      `buildOctree: filtered ${points.length - sane.length} points with extreme coordinates`,
    );
  }

  if (sane.length === 0) {
    return emptyCell("root", 0);
  }

  const bounds = computeBounds(sane);
  // Pad bounds slightly to avoid edge cases
  const pad = 0.001;
  bounds.minX -= pad;
  bounds.minY -= pad;
  bounds.minZ -= pad;
  bounds.maxX += pad;
  bounds.maxY += pad;
  bounds.maxZ += pad;

  return subdivide(sane, bounds, "root", 0, options);
}

function subdivide(
  points: OctreeInput[],
  bounds: Bounds,
  cellId: string,
  level: number,
  options: BuildOptions,
): OctreeCell {
  const maxDepth = options.maxDepth ?? 10;
  const sampleBudget = options.sampleBudget ?? 500;

  // Compute stats from ALL points (before sampling)
  const centroid = computeCentroid(points);
  const spread = computeSpread(points, centroid);
  const geometricError = computeGeometricError(bounds);

  // Leaf: under threshold or max depth reached — keep ALL points
  if (points.length <= options.maxPerLeaf || level >= maxDepth) {
    const positions = points.map(toPosition);
    const cellDiag = computeGeometricError(bounds) * 2;
    const flags = detectBoundary(positions, cellDiag);
    for (let i = 0; i < positions.length; i++) {
      positions[i].isBoundary = flags[i];
    }
    return {
      cellId,
      level,
      bounds,
      centroid,
      spread,
      nodeCount: points.length,
      geometricError,
      positions,
      children: null,
      activity: 0,
    };
  }

  // Sample a budget of well-distributed points for THIS cell.
  // Uses grid-based sampling: divide the cell into a grid, pick one
  // point per occupied grid cell. Gives even spatial coverage.
  const budget = Math.min(sampleBudget, points.length);
  const { sampled, remaining } = gridSample(points, bounds, budget);

  // Subdivide remaining points into 8 octants
  const midX = (bounds.minX + bounds.maxX) / 2;
  const midY = (bounds.minY + bounds.maxY) / 2;
  const midZ = (bounds.minZ + bounds.maxZ) / 2;

  const octants: OctreeInput[][] = Array.from({ length: 8 }, () => []);

  for (const p of remaining) {
    const idx =
      (p.x >= midX ? 1 : 0) |
      (p.y >= midY ? 2 : 0) |
      (p.z >= midZ ? 4 : 0);
    octants[idx].push(p);
  }

  const childBounds = getOctantBounds(bounds, midX, midY, midZ);
  const children: OctreeCell[] = [];

  for (let i = 0; i < 8; i++) {
    if (octants[i].length === 0) continue;
    const childId = `${cellId}-${i}`;
    children.push(
      subdivide(octants[i], childBounds[i], childId, level + 1, options),
    );
  }

  const sampledPositions = sampled.map(toPosition);
  const cellDiag = computeGeometricError(bounds) * 2;
  const flags = detectBoundary(sampledPositions, cellDiag);
  for (let i = 0; i < sampledPositions.length; i++) {
    sampledPositions[i].isBoundary = flags[i];
  }

  return {
    cellId,
    level,
    bounds,
    centroid,
    spread,
    nodeCount: points.length,
    geometricError,
    positions: sampledPositions,
    children: children.length > 0 ? children : null,
    activity: 0,
  };
}

function toPosition(p: OctreeInput): OctreePosition {
  return { id: p.id, x: p.x, y: p.y, z: p.z, isBoundary: false };
}

/**
 * Grid-based spatial sampling.
 *
 * Divides the bounding volume into a grid with ~budget cells.
 * Picks one point closest to each occupied grid cell's center.
 * Returns sampled points and remaining (non-sampled) points.
 *
 * This gives even spatial coverage — important for the cloud to
 * look uniform at coarse zoom levels.
 */
function gridSample(
  points: OctreeInput[],
  bounds: Bounds,
  budget: number,
): { sampled: OctreeInput[]; remaining: OctreeInput[] } {
  // Compute grid resolution: cube root of budget gives ~budget cells
  const gridRes = Math.max(2, Math.ceil(Math.cbrt(budget)));
  const dx = (bounds.maxX - bounds.minX) / gridRes;
  const dy = (bounds.maxY - bounds.minY) / gridRes;
  const dz = (bounds.maxZ - bounds.minZ) / gridRes;

  // Map each point to a grid cell. Keep the one closest to cell center.
  const cellMap = new Map<number, { point: OctreeInput; dist2: number }>();

  for (const p of points) {
    const gx = Math.min(gridRes - 1, Math.floor((p.x - bounds.minX) / dx));
    const gy = Math.min(gridRes - 1, Math.floor((p.y - bounds.minY) / dy));
    const gz = Math.min(gridRes - 1, Math.floor((p.z - bounds.minZ) / dz));
    const key = gx + gy * gridRes + gz * gridRes * gridRes;

    // Distance to cell center
    const cx = bounds.minX + (gx + 0.5) * dx;
    const cy = bounds.minY + (gy + 0.5) * dy;
    const cz = bounds.minZ + (gz + 0.5) * dz;
    const dist2 = (p.x - cx) ** 2 + (p.y - cy) ** 2 + (p.z - cz) ** 2;

    const existing = cellMap.get(key);
    if (!existing || dist2 < existing.dist2) {
      cellMap.set(key, { point: p, dist2 });
    }
  }

  // Collect sampled IDs for fast lookup
  const sampledIds = new Set<string>();
  const sampled: OctreeInput[] = [];

  for (const entry of cellMap.values()) {
    sampledIds.add(entry.point.id);
    sampled.push(entry.point);
    if (sampled.length >= budget) break;
  }

  // Everything not sampled goes to children
  const remaining = points.filter((p) => !sampledIds.has(p.id));

  return { sampled, remaining };
}

export function computeBounds(points: OctreeInput[]): Bounds {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.z < minZ) minZ = p.z;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    if (p.z > maxZ) maxZ = p.z;
  }

  return { minX, minY, minZ, maxX, maxY, maxZ };
}

export function computeCentroid(
  points: OctreeInput[],
): { x: number; y: number; z: number } {
  let x = 0, y = 0, z = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
    z += p.z;
  }
  const n = points.length;
  return { x: x / n, y: y / n, z: z / n };
}

export function computeSpread(
  points: OctreeInput[],
  centroid: { x: number; y: number; z: number },
): number {
  let maxDist2 = 0;
  for (const p of points) {
    const d2 =
      (p.x - centroid.x) ** 2 +
      (p.y - centroid.y) ** 2 +
      (p.z - centroid.z) ** 2;
    if (d2 > maxDist2) maxDist2 = d2;
  }
  return Math.sqrt(maxDist2);
}

export function computeGeometricError(bounds: Bounds): number {
  const dx = bounds.maxX - bounds.minX;
  const dy = bounds.maxY - bounds.minY;
  const dz = bounds.maxZ - bounds.minZ;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) / 2;
}

function getOctantBounds(
  bounds: Bounds,
  midX: number,
  midY: number,
  midZ: number,
): Bounds[] {
  return [
    { minX: bounds.minX, minY: bounds.minY, minZ: bounds.minZ, maxX: midX, maxY: midY, maxZ: midZ },
    { minX: midX, minY: bounds.minY, minZ: bounds.minZ, maxX: bounds.maxX, maxY: midY, maxZ: midZ },
    { minX: bounds.minX, minY: midY, minZ: bounds.minZ, maxX: midX, maxY: bounds.maxY, maxZ: midZ },
    { minX: midX, minY: midY, minZ: bounds.minZ, maxX: bounds.maxX, maxY: bounds.maxY, maxZ: midZ },
    { minX: bounds.minX, minY: bounds.minY, minZ: midZ, maxX: midX, maxY: midY, maxZ: bounds.maxZ },
    { minX: midX, minY: bounds.minY, minZ: midZ, maxX: bounds.maxX, maxY: midY, maxZ: bounds.maxZ },
    { minX: bounds.minX, minY: midY, minZ: midZ, maxX: midX, maxY: bounds.maxY, maxZ: bounds.maxZ },
    { minX: midX, minY: midY, minZ: midZ, maxX: bounds.maxX, maxY: bounds.maxY, maxZ: bounds.maxZ },
  ];
}
