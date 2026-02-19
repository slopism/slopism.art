/**
 * Fast kNN via 3D spatial hash grid.
 * O(n) build, O(1) amortized per query. One-time computation for ~9000 points.
 */

export type KnnResult = {
  /** Deduplicated neighbor pairs [i0, j0, i1, j1, ...] where i < j. */
  pairs: Uint16Array;
  pairCount: number;
  /** Degree (neighbor count) per point. */
  degrees: Uint16Array;
};

/**
 * Build kNN graph from interleaved xyz positions.
 * Returns deduplicated pairs (each edge stored once) and per-point degree.
 */
export function buildGridKnn(
  positions: Float32Array,
  count: number,
  k: number,
): KnnResult {
  // Compute bounding box
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < count; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }

  const rangeX = maxX - minX || 1;
  const rangeY = maxY - minY || 1;
  const rangeZ = maxZ - minZ || 1;
  const maxRange = Math.max(rangeX, rangeY, rangeZ);
  const cellSize = maxRange / Math.cbrt(count) * 2;
  const invCell = 1 / cellSize;

  // Build spatial hash: cell key → array of point indices
  const grid = new Map<number, number[]>();
  const PRIME1 = 73856093, PRIME2 = 19349663, PRIME3 = 83492791;
  const TABLE_SIZE = count * 2;

  for (let i = 0; i < count; i++) {
    const ix = Math.floor((positions[i * 3] - minX) * invCell);
    const iy = Math.floor((positions[i * 3 + 1] - minY) * invCell);
    const iz = Math.floor((positions[i * 3 + 2] - minZ) * invCell);
    const key = ((ix * PRIME1) ^ (iy * PRIME2) ^ (iz * PRIME3)) % TABLE_SIZE;
    let bucket = grid.get(key);
    if (!bucket) { bucket = []; grid.set(key, bucket); }
    bucket.push(i);
  }

  // For each point, find K nearest neighbors from 27-cell neighborhood
  const degrees = new Uint16Array(count);
  const pairSet = new Set<number>(); // encode pair as i * count + j
  const maxPairs = count * k; // upper bound
  const pairs = new Uint16Array(maxPairs * 2);
  let pairCount = 0;

  // Reusable buffer for candidate distances
  const candidates: { idx: number; distSq: number }[] = [];

  for (let i = 0; i < count; i++) {
    const px = positions[i * 3], py = positions[i * 3 + 1], pz = positions[i * 3 + 2];
    const cix = Math.floor((px - minX) * invCell);
    const ciy = Math.floor((py - minY) * invCell);
    const ciz = Math.floor((pz - minZ) * invCell);

    candidates.length = 0;

    // Search 27 neighboring cells
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const key = (((cix + dx) * PRIME1) ^ ((ciy + dy) * PRIME2) ^ ((ciz + dz) * PRIME3)) % TABLE_SIZE;
          const bucket = grid.get(key);
          if (!bucket) continue;
          for (const j of bucket) {
            if (j === i) continue;
            const ddx = positions[j * 3] - px;
            const ddy = positions[j * 3 + 1] - py;
            const ddz = positions[j * 3 + 2] - pz;
            candidates.push({ idx: j, distSq: ddx * ddx + ddy * ddy + ddz * ddz });
          }
        }
      }
    }

    // Sort by distance, take top K
    candidates.sort((a, b) => a.distSq - b.distSq);
    const take = Math.min(k, candidates.length);

    for (let n = 0; n < take; n++) {
      const j = candidates[n].idx;
      const lo = Math.min(i, j), hi = Math.max(i, j);
      const pairKey = lo * count + hi;
      if (pairSet.has(pairKey)) continue;
      pairSet.add(pairKey);

      pairs[pairCount * 2] = lo;
      pairs[pairCount * 2 + 1] = hi;
      pairCount++;
      degrees[lo]++;
      degrees[hi]++;
    }
  }

  return { pairs, pairCount, degrees };
}
