import * as THREE from "three";

const BOUNDS_PADDING = 0.14;

export type Bounds3 = {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
};

export type HeatSeed = {
  id: string;
  x: number;
  y: number;
  z: number;
  flux: number;
  branchiness: number;
  curation: number;
};

export type HeatGrid = {
  size: number;
  flux: Float32Array;
  branchiness: Float32Array;
  curation: Float32Array;
};

export function sampleHeatCells(cells: HeatSeed[], target: number): HeatSeed[] {
  if (cells.length <= target) return [...cells];
  const ranked = cells
    .map((cell) => ({
      cell,
      score: cell.flux * 0.82 + cell.branchiness * 0.12 + hashToUnit(cell.id) * 0.06,
    }))
    .sort((a, b) => b.score - a.score);
  return ranked.slice(0, target).map((entry) => entry.cell);
}

export function buildHeatGrid(cells: HeatSeed[], gridSize: number, bounds: Bounds3): HeatGrid {
  const size = clamp(Math.round(gridSize), 10, 48);
  const total = size * size * size;
  const flux = new Float32Array(total);
  const branchiness = new Float32Array(total);
  const curation = new Float32Array(total);

  const sx = Math.max(bounds.maxX - bounds.minX, 1e-6);
  const sy = Math.max(bounds.maxY - bounds.minY, 1e-6);
  const sz = Math.max(bounds.maxZ - bounds.minZ, 1e-6);

  for (const cell of cells) {
    let index = parseHeatIndex(cell.id);
    if (index < 0 || index >= total) {
      const ix = clamp(Math.floor(((cell.x - bounds.minX) / sx) * (size - 1)), 0, size - 1);
      const iy = clamp(Math.floor(((cell.y - bounds.minY) / sy) * (size - 1)), 0, size - 1);
      const iz = clamp(Math.floor(((cell.z - bounds.minZ) / sz) * (size - 1)), 0, size - 1);
      index = toIndex(ix, iy, iz, size);
    }

    flux[index] += cell.flux;
    branchiness[index] += cell.branchiness * cell.flux;
    curation[index] += cell.curation * cell.flux;
  }

  normalizeField(flux);
  normalizeField(branchiness);
  normalizeField(curation);
  blurField(flux, size, 1);
  blurField(branchiness, size, 1);
  blurField(curation, size, 1);

  return { size, flux, branchiness, curation };
}

export function sampleGrid(
  field: Float32Array,
  size: number,
  x: number,
  y: number,
  z: number,
): number {
  const gx = x * (size - 1);
  const gy = y * (size - 1);
  const gz = z * (size - 1);
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const z0 = Math.floor(gz);
  const x1 = Math.min(x0 + 1, size - 1);
  const y1 = Math.min(y0 + 1, size - 1);
  const z1 = Math.min(z0 + 1, size - 1);
  const tx = gx - x0;
  const ty = gy - y0;
  const tz = gz - z0;

  const c000 = field[toIndex(x0, y0, z0, size)];
  const c100 = field[toIndex(x1, y0, z0, size)];
  const c010 = field[toIndex(x0, y1, z0, size)];
  const c110 = field[toIndex(x1, y1, z0, size)];
  const c001 = field[toIndex(x0, y0, z1, size)];
  const c101 = field[toIndex(x1, y0, z1, size)];
  const c011 = field[toIndex(x0, y1, z1, size)];
  const c111 = field[toIndex(x1, y1, z1, size)];

  const c00 = c000 * (1 - tx) + c100 * tx;
  const c10 = c010 * (1 - tx) + c110 * tx;
  const c01 = c001 * (1 - tx) + c101 * tx;
  const c11 = c011 * (1 - tx) + c111 * tx;
  const c0 = c00 * (1 - ty) + c10 * ty;
  const c1 = c01 * (1 - ty) + c11 * ty;
  return c0 * (1 - tz) + c1 * tz;
}

export function computeSeedBounds(seeds: Array<{ x: number; y: number; z: number }>): Bounds3 | null {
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
    minX: minX - dx * BOUNDS_PADDING,
    minY: minY - dy * BOUNDS_PADDING,
    minZ: minZ - dz * BOUNDS_PADDING,
    maxX: maxX + dx * BOUNDS_PADDING,
    maxY: maxY + dy * BOUNDS_PADDING,
    maxZ: maxZ + dz * BOUNDS_PADDING,
  };
}

export function toIndex(ix: number, iy: number, iz: number, size: number): number {
  return ix + iy * size + iz * size * size;
}

function parseHeatIndex(id: string): number {
  if (!id.startsWith("heat_")) return -1;
  const parsed = Number(id.slice(5));
  return Number.isFinite(parsed) ? Math.floor(parsed) : -1;
}

function normalizeField(field: Float32Array): void {
  let max = 0;
  for (let i = 0; i < field.length; i++) {
    if (field[i] > max) max = field[i];
  }
  if (max <= 1e-6) return;
  const inv = 1 / max;
  for (let i = 0; i < field.length; i++) field[i] *= inv;
}

function blurField(field: Float32Array, size: number, passes: number): void {
  const tmp = new Float32Array(field.length);
  const neighbors: Array<[number, number, number]> = [
    [0, 0, 0],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  for (let pass = 0; pass < passes; pass++) {
    for (let z = 0; z < size; z++) {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          let sum = 0;
          let count = 0;
          for (const [dx, dy, dz] of neighbors) {
            const nx = x + dx;
            const ny = y + dy;
            const nz = z + dz;
            if (nx < 0 || ny < 0 || nz < 0 || nx >= size || ny >= size || nz >= size) {
              continue;
            }
            sum += field[toIndex(nx, ny, nz, size)];
            count += 1;
          }
          tmp[toIndex(x, y, z, size)] = count > 0 ? sum / count : 0;
        }
      }
    }
    field.set(tmp);
  }
}

function hashToUnit(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 10_000) / 10_000;
}

function clamp(value: number, min: number, max: number): number {
  return THREE.MathUtils.clamp(value, min, max);
}
