import type { Bounds } from "./build.js";

type Vec3 = { x: number; y: number; z: number };

type HeatBundle = {
  id: string;
  weight: number;
  avgCredit: number;
  path: [Vec3, Vec3, Vec3];
};

type HeatAccum = {
  flux: number;
  dirX: number;
  dirY: number;
  dirZ: number;
  curationWeighted: number;
};

export type RootTopologyHeatCell = {
  id: string;
  x: number;
  y: number;
  z: number;
  flux: number;
  branchiness: number;
  curation: number;
};

export type RootTopologyHeatPayload = {
  version: 1;
  gridSize: number;
  maxFlux: number;
  cellCount: number;
  cells: RootTopologyHeatCell[];
};

type BuildHeatOptions = {
  gridSize?: number;
  maxCells?: number;
};

const DEFAULT_GRID_SIZE = 30;
const DEFAULT_MAX_CELLS = 6_000;

export function buildRootTopologyHeat(
  bounds: Bounds,
  bundles: HeatBundle[],
  options?: BuildHeatOptions,
): RootTopologyHeatPayload {
  const gridSize = options?.gridSize ?? DEFAULT_GRID_SIZE;
  const maxCells = options?.maxCells ?? DEFAULT_MAX_CELLS;
  const totalCells = gridSize * gridSize * gridSize;
  if (bundles.length === 0) {
    return {
      version: 1,
      gridSize,
      maxFlux: 0,
      cellCount: 0,
      cells: [],
    };
  }

  const accums: HeatAccum[] = Array.from({ length: totalCells }, () => ({
    flux: 0,
    dirX: 0,
    dirY: 0,
    dirZ: 0,
    curationWeighted: 0,
  }));
  const maxBundleWeight = Math.max(0.0001, ...bundles.map((bundle) => bundle.weight));
  const invRangeX = 1 / Math.max(bounds.maxX - bounds.minX, 1e-6);
  const invRangeY = 1 / Math.max(bounds.maxY - bounds.minY, 1e-6);
  const invRangeZ = 1 / Math.max(bounds.maxZ - bounds.minZ, 1e-6);

  for (const bundle of bundles) {
    const weightNorm = bundle.weight / maxBundleWeight;
    const samples = clamp(Math.round(9 + weightNorm * 22), 9, 31);
    const sampleWeight = bundle.weight / Math.max(1, samples);

    for (let i = 0; i < samples; i++) {
      const t = samples <= 1 ? 0.5 : i / (samples - 1);
      const point = quadraticBezier(bundle.path[0], bundle.path[1], bundle.path[2], t);
      const tangent = quadraticBezierTangent(
        bundle.path[0],
        bundle.path[1],
        bundle.path[2],
        t,
      );
      const tangentLength = Math.sqrt(
        tangent.x * tangent.x +
          tangent.y * tangent.y +
          tangent.z * tangent.z,
      );
      const tx = tangentLength > 1e-6 ? Math.abs(tangent.x / tangentLength) : 0;
      const ty = tangentLength > 1e-6 ? Math.abs(tangent.y / tangentLength) : 0;
      const tz = tangentLength > 1e-6 ? Math.abs(tangent.z / tangentLength) : 0;

      const ix = clamp(
        Math.floor((point.x - bounds.minX) * invRangeX * (gridSize - 1)),
        0,
        gridSize - 1,
      );
      const iy = clamp(
        Math.floor((point.y - bounds.minY) * invRangeY * (gridSize - 1)),
        0,
        gridSize - 1,
      );
      const iz = clamp(
        Math.floor((point.z - bounds.minZ) * invRangeZ * (gridSize - 1)),
        0,
        gridSize - 1,
      );
      const index = toIndex(ix, iy, iz, gridSize);
      const cell = accums[index];
      cell.flux += sampleWeight;
      cell.dirX += tx * sampleWeight;
      cell.dirY += ty * sampleWeight;
      cell.dirZ += tz * sampleWeight;
      cell.curationWeighted += Math.max(bundle.avgCredit, 0) * sampleWeight;
    }
  }

  const rawCells: Array<{
    index: number;
    fluxRaw: number;
    branchinessRaw: number;
    curationRaw: number;
  }> = [];
  for (let index = 0; index < accums.length; index++) {
    const cell = accums[index];
    if (cell.flux <= 1e-6) continue;
    const directionSum = cell.dirX + cell.dirY + cell.dirZ;
    const maxAxis = Math.max(cell.dirX, cell.dirY, cell.dirZ);
    const branchiness = directionSum > 1e-6 ? 1 - maxAxis / directionSum : 0;
    const curation = cell.curationWeighted / Math.max(cell.flux, 1e-6);

    rawCells.push({
      index,
      fluxRaw: cell.flux,
      branchinessRaw: clamp(branchiness, 0, 1),
      curationRaw: Math.max(curation, 0),
    });
  }

  if (rawCells.length === 0) {
    return {
      version: 1,
      gridSize,
      maxFlux: 0,
      cellCount: 0,
      cells: [],
    };
  }

  const fluxP95 = percentile(rawCells.map((cell) => cell.fluxRaw), 0.95);
  const curationP95 = percentile(rawCells.map((cell) => cell.curationRaw), 0.95);
  rawCells.sort((a, b) => b.fluxRaw - a.fluxRaw);
  const selected = rawCells.slice(0, maxCells);
  const cells: RootTopologyHeatCell[] = selected.map((cell) => {
    const { x, y, z } = indexToWorld(cell.index, gridSize, bounds);
    return {
      id: `heat_${cell.index}`,
      x,
      y,
      z,
      flux: clamp(cell.fluxRaw / Math.max(fluxP95, 1e-6), 0, 1),
      branchiness: cell.branchinessRaw,
      curation: clamp(cell.curationRaw / Math.max(curationP95, 1e-6), 0, 1),
    };
  });

  return {
    version: 1,
    gridSize,
    maxFlux: fluxP95,
    cellCount: cells.length,
    cells,
  };
}

function toIndex(ix: number, iy: number, iz: number, size: number): number {
  return ix + iy * size + iz * size * size;
}

function indexToWorld(index: number, size: number, bounds: Bounds): Vec3 {
  const iz = Math.floor(index / (size * size));
  const rem = index - iz * size * size;
  const iy = Math.floor(rem / size);
  const ix = rem - iy * size;

  const fx = (ix + 0.5) / size;
  const fy = (iy + 0.5) / size;
  const fz = (iz + 0.5) / size;
  return {
    x: bounds.minX + fx * (bounds.maxX - bounds.minX),
    y: bounds.minY + fy * (bounds.maxY - bounds.minY),
    z: bounds.minZ + fz * (bounds.maxZ - bounds.minZ),
  };
}

function quadraticBezier(a: Vec3, b: Vec3, c: Vec3, t: number): Vec3 {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * b.x + t * t * c.x,
    y: u * u * a.y + 2 * u * t * b.y + t * t * c.y,
    z: u * u * a.z + 2 * u * t * b.z + t * t * c.z,
  };
}

function quadraticBezierTangent(a: Vec3, b: Vec3, c: Vec3, t: number): Vec3 {
  return {
    x: 2 * (1 - t) * (b.x - a.x) + 2 * t * (c.x - b.x),
    y: 2 * (1 - t) * (b.y - a.y) + 2 * t * (c.y - b.y),
    z: 2 * (1 - t) * (b.z - a.z) + 2 * t * (c.z - b.z),
  };
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * p)));
  return sorted[idx];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
