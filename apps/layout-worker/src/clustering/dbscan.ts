/** DBSCAN clustering on 3D positions. Pure math — no DB, no side effects. */

export interface Point3D {
  id: string;
  x: number;
  y: number;
  z: number;
}

/**
 * DBSCAN implementation for 3D spatial clustering.
 *
 * Uses a grid-based spatial index for O(n) expected-time neighbor queries
 * instead of O(n²) brute force. At eps=50 with thousands of points,
 * this makes a significant difference.
 *
 * @param points — array of {id, x, y, z}
 * @param eps — neighborhood radius
 * @param minPts — minimum points to form a cluster
 * @returns Map<nodeId, clusterId> where clusterId = -1 means noise
 */
export function dbscan(
  points: Point3D[],
  eps: number,
  minPts: number,
): Map<string, number> {
  if (points.length === 0) return new Map();

  const labels = new Map<string, number>();
  const index = buildSpatialIndex(points, eps);

  let clusterId = 0;

  for (const point of points) {
    if (labels.has(point.id)) continue;

    const neighbors = rangeQuery(index, point, eps);

    if (neighbors.length < minPts) {
      labels.set(point.id, -1); // noise
      continue;
    }

    // Start new cluster
    labels.set(point.id, clusterId);
    const seed = new Set<string>(neighbors.map((n) => n.id));
    seed.delete(point.id);

    const queue = [...seed];
    let qi = 0;

    while (qi < queue.length) {
      const currentId = queue[qi++];
      const current = index.pointMap.get(currentId)!;

      const prevLabel = labels.get(currentId);
      if (prevLabel === -1) {
        // Was noise, now border point
        labels.set(currentId, clusterId);
      }
      if (prevLabel !== undefined && prevLabel !== -1) {
        continue; // already in a cluster
      }

      labels.set(currentId, clusterId);

      const currentNeighbors = rangeQuery(index, current, eps);
      if (currentNeighbors.length >= minPts) {
        for (const n of currentNeighbors) {
          if (!seed.has(n.id)) {
            seed.add(n.id);
            queue.push(n.id);
          }
        }
      }
    }

    clusterId++;
  }

  return labels;
}

// --- Spatial index for efficient range queries ---

interface SpatialIndex {
  cells: Map<string, Point3D[]>;
  cellSize: number;
  pointMap: Map<string, Point3D>;
}

function cellKey(x: number, y: number, z: number, cellSize: number): string {
  const cx = Math.floor(x / cellSize);
  const cy = Math.floor(y / cellSize);
  const cz = Math.floor(z / cellSize);
  return `${cx},${cy},${cz}`;
}

function buildSpatialIndex(points: Point3D[], eps: number): SpatialIndex {
  const cellSize = eps;
  const cells = new Map<string, Point3D[]>();
  const pointMap = new Map<string, Point3D>();

  for (const p of points) {
    pointMap.set(p.id, p);
    const key = cellKey(p.x, p.y, p.z, cellSize);
    const cell = cells.get(key);
    if (cell) {
      cell.push(p);
    } else {
      cells.set(key, [p]);
    }
  }

  return { cells, cellSize, pointMap };
}

function rangeQuery(
  index: SpatialIndex,
  point: Point3D,
  eps: number,
): Point3D[] {
  const result: Point3D[] = [];
  const eps2 = eps * eps;
  const cs = index.cellSize;

  // Check the 27 neighboring cells (3x3x3 grid around the point's cell)
  const cx = Math.floor(point.x / cs);
  const cy = Math.floor(point.y / cs);
  const cz = Math.floor(point.z / cs);

  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        const key = `${cx + dx},${cy + dy},${cz + dz}`;
        const cell = index.cells.get(key);
        if (!cell) continue;

        for (const p of cell) {
          const dist2 =
            (p.x - point.x) ** 2 +
            (p.y - point.y) ** 2 +
            (p.z - point.z) ** 2;
          if (dist2 <= eps2) {
            result.push(p);
          }
        }
      }
    }
  }

  return result;
}
