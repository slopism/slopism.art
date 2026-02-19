/**
 * Adaptive-depth octree builder. Pure math — no DB, no side effects.
 *
 * Subdivides cells with > maxPerLeaf nodes. Each cell stores:
 * bounds, centroid, spread, nodeCount, geometricError, data payload.
 */

export interface OctreeInput {
  id: string;
  x: number;
  y: number;
  z: number;
  clusterId: string | null;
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
  /** Unique cell ID (path-based, e.g. "0", "0-3", "0-3-7") */
  cellId: string;
  level: number;
  bounds: Bounds;
  centroid: { x: number; y: number; z: number };
  spread: number;
  nodeCount: number;
  geometricError: number;
  /** Graph node IDs in this cell (only for leaf cells) */
  nodeIds: string[];
  /** Child cells (null for leaf cells) */
  children: OctreeCell[] | null;
  /** Average activity placeholder */
  activity: number;
}

export interface BuildOptions {
  maxPerLeaf: number;
  maxDepth?: number;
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
    nodeIds: [],
    children: null,
    activity: 0,
  };
}

/**
 * Build an adaptive-depth octree from a set of positioned nodes.
 * Cells with more than maxPerLeaf nodes are subdivided into 8 children.
 */
export function buildOctree(
  points: OctreeInput[],
  options: BuildOptions,
): OctreeCell {
  if (points.length === 0) {
    return emptyCell("root", 0);
  }

  const bounds = computeBounds(points);
  // Pad bounds slightly to avoid edge cases
  const pad = 0.001;
  bounds.minX -= pad;
  bounds.minY -= pad;
  bounds.minZ -= pad;
  bounds.maxX += pad;
  bounds.maxY += pad;
  bounds.maxZ += pad;

  return subdivide(points, bounds, "root", 0, options);
}

function subdivide(
  points: OctreeInput[],
  bounds: Bounds,
  cellId: string,
  level: number,
  options: BuildOptions,
): OctreeCell {
  const maxDepth = options.maxDepth ?? 10;
  const centroid = computeCentroid(points);
  const spread = computeSpread(points, centroid);
  const geometricError = computeGeometricError(bounds);

  // Leaf: under threshold or max depth reached
  if (points.length <= options.maxPerLeaf || level >= maxDepth) {
    return {
      cellId,
      level,
      bounds,
      centroid,
      spread,
      nodeCount: points.length,
      geometricError,
      nodeIds: points.map((p) => p.id),
      children: null,
      activity: 0,
    };
  }

  // Subdivide into 8 octants
  const midX = (bounds.minX + bounds.maxX) / 2;
  const midY = (bounds.minY + bounds.maxY) / 2;
  const midZ = (bounds.minZ + bounds.maxZ) / 2;

  const octants: OctreeInput[][] = Array.from({ length: 8 }, () => []);

  for (const p of points) {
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

  return {
    cellId,
    level,
    bounds,
    centroid,
    spread,
    nodeCount: points.length,
    geometricError,
    nodeIds: [],
    children: children.length > 0 ? children : null,
    activity: 0,
  };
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
