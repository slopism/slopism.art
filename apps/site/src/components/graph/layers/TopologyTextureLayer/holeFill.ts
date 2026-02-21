import * as THREE from "three";

type FieldSeed = {
  x: number;
  y: number;
  z: number;
  radiusFactor: number;
  strength: number;
};

const HOLE_FILL_GRID = 12;
const HOLE_FILL_MAX_SEEDS = 90;
const FIT_PADDING = 0.16;

export function buildHoleFillSeeds(seeds: FieldSeed[]): FieldSeed[] {
  if (seeds.length < 12) return [];
  const bounds = computeSeedBounds(seeds);
  if (!bounds) return [];

  const size = HOLE_FILL_GRID;
  const occ = new Uint8Array(size * size * size);
  const idx = (x: number, y: number, z: number) => x + y * size + z * size * size;
  const toCell = (value: number, min: number, max: number) =>
    THREE.MathUtils.clamp(
      Math.floor(((value - min) / Math.max(max - min, 1e-5)) * (size - 1)),
      0,
      size - 1,
    );

  for (const seed of seeds) {
    const x = toCell(seed.x, bounds.minX, bounds.maxX);
    const y = toCell(seed.y, bounds.minY, bounds.maxY);
    const z = toCell(seed.z, bounds.minZ, bounds.maxZ);
    occ[idx(x, y, z)] = 1;
  }

  const out: FieldSeed[] = [];
  const toWorld = (cell: number, min: number, max: number) =>
    min + ((cell + 0.5) / size) * (max - min);
  const neighbors: Array<[number, number, number]> = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0],
    [0, -1, 0], [0, 0, 1], [0, 0, -1],
  ];

  for (let z = 1; z < size - 1 && out.length < HOLE_FILL_MAX_SEEDS; z++) {
    for (let y = 1; y < size - 1 && out.length < HOLE_FILL_MAX_SEEDS; y++) {
      for (let x = 1; x < size - 1 && out.length < HOLE_FILL_MAX_SEEDS; x++) {
        if (occ[idx(x, y, z)] === 1) continue;
        let adjacent = 0;
        for (const [dx, dy, dz] of neighbors) {
          if (occ[idx(x + dx, y + dy, z + dz)] === 1) adjacent++;
        }
        if (adjacent < 4) continue;
        out.push({
          x: toWorld(x, bounds.minX, bounds.maxX),
          y: toWorld(y, bounds.minY, bounds.maxY),
          z: toWorld(z, bounds.minZ, bounds.maxZ),
          radiusFactor: 0.026,
          strength: 0.48,
        });
      }
    }
  }
  return out;
}

function computeSeedBounds(seeds: FieldSeed[]): {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
} | null {
  if (seeds.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const seed of seeds) {
    if (seed.x < minX) minX = seed.x;
    if (seed.y < minY) minY = seed.y;
    if (seed.z < minZ) minZ = seed.z;
    if (seed.x > maxX) maxX = seed.x;
    if (seed.y > maxY) maxY = seed.y;
    if (seed.z > maxZ) maxZ = seed.z;
  }

  const dx = Math.max(maxX - minX, 1);
  const dy = Math.max(maxY - minY, 1);
  const dz = Math.max(maxZ - minZ, 1);

  return {
    minX: minX - dx * FIT_PADDING,
    minY: minY - dy * FIT_PADDING,
    minZ: minZ - dz * FIT_PADDING,
    maxX: maxX + dx * FIT_PADDING,
    maxY: maxY + dy * FIT_PADDING,
    maxZ: maxZ + dz * FIT_PADDING,
  };
}
