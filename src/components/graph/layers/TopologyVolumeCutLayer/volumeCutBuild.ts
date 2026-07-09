import type { GraphTopologyHeatData, OctreeCellPosition } from "../../types";
import {
  buildHeatGrid,
  computeSeedBounds,
  type Bounds3,
  type HeatSeed,
} from "../TopologyVolumeLayer/heatField";
import {
  clamp,
  downsampleUniform,
} from "../TopologyVolumeDissolveLayer/volumeDissolveData";

const MAX_SOURCE_CELLS = 12_000;
const FALLBACK_SOURCE_POINTS = 3_600;
const MIN_GRID_SIZE = 16;
const MAX_GRID_SIZE = 44;
const FALLBACK_GRID_SIZE = 24;

export type CutVolumeBuildResult = {
  bounds: Bounds3;
  grid: {
    size: number;
    flux: Float32Array;
    branchiness: Float32Array;
    curation: Float32Array;
  };
};

export function buildCutVolumeFromHeat(
  topologyHeat: GraphTopologyHeatData | null,
): CutVolumeBuildResult | null {
  const cells = topologyHeat?.cells ?? [];
  if (cells.length === 0) return null;

  const sampled = downsampleUniform(cells, MAX_SOURCE_CELLS);
  const seeds: HeatSeed[] = sampled.map((cell) => ({
    id: cell.id,
    x: cell.x,
    y: cell.y,
    z: cell.z,
    flux: clamp(cell.flux, 0, 1),
    branchiness: clamp(cell.branchiness, 0, 1),
    curation: clamp(cell.curation, 0, 1),
  }));

  const bounds = computeSeedBounds(seeds);
  if (!bounds) return null;

  const gridSize = clamp(Math.round(topologyHeat?.gridSize ?? 30), MIN_GRID_SIZE, MAX_GRID_SIZE);
  const grid = buildHeatGrid(seeds, gridSize, bounds);
  return { bounds, grid };
}

export function buildCutVolumeFromPositions(
  positions: OctreeCellPosition[],
): CutVolumeBuildResult | null {
  if (positions.length === 0) return null;

  const stride = Math.max(1, Math.ceil(positions.length / FALLBACK_SOURCE_POINTS));
  const seeds: HeatSeed[] = [];
  for (let i = 0; i < positions.length && seeds.length < FALLBACK_SOURCE_POINTS; i += stride) {
    const point = positions[i];
    seeds.push({
      id: point.id,
      x: point.x,
      y: point.y,
      z: point.z,
      flux: 0.35,
      branchiness: 0.16,
      curation: 0,
    });
  }

  const bounds = computeSeedBounds(seeds);
  if (!bounds) return null;
  const grid = buildHeatGrid(seeds, FALLBACK_GRID_SIZE, bounds);
  return { bounds, grid };
}
