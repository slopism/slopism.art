import type { Bounds } from "./build.js";
import {
  buildRootTopologyHeat,
  type RootTopologyHeatPayload,
} from "./topologyHeat.js";

type PositionedNode = {
  id: string;
  x: number;
  y: number;
  z: number;
};

type PositionedEdge = {
  parentId: string;
  childId: string;
  creditScore: number;
};

type Vec3 = { x: number; y: number; z: number };

type AreaAccum = {
  index: number;
  ix: number;
  iy: number;
  iz: number;
  count: number;
  edgeWeight: number;
  sumX: number;
  sumY: number;
  sumZ: number;
  score: number;
};

type BundleAccum = {
  a: number;
  b: number;
  count: number;
  weight: number;
  creditSum: number;
};

export type RootTopologyBundle = {
  id: string;
  a: number;
  b: number;
  count: number;
  weight: number;
  avgCredit: number;
  path: [Vec3, Vec3, Vec3];
};

export type RootTopologyPoint = {
  id: string;
  x: number;
  y: number;
  z: number;
};

export type RootTopologyArea = {
  id: string;
  octant: number;
  label: string;
  x: number;
  y: number;
  z: number;
  nodeCount: number;
  density: number;
};

export type RootTopologyPayload = {
  version: 1;
  bundles: RootTopologyBundle[];
  scaffoldPoints: RootTopologyPoint[];
  totalEdgeWeight: number;
};

type BuildOptions = {
  gridSize?: number;
  maxAreas?: number;
  maxBundles?: number;
  maxScaffoldPoints?: number;
};

const DEFAULT_GRID_SIZE = 10;
const DEFAULT_MAX_AREAS = 120;
const DEFAULT_MAX_BUNDLES = 120;
const DEFAULT_MAX_SCAFFOLD_POINTS = 2_400;
const STITCH_WEIGHT_FACTOR = 0.36;
const BACKFILL_WEIGHT_FLOOR_RATIO = 0.16;
const MIDPOINT_OFFSET_BASE = 0.03;
const MIDPOINT_OFFSET_WEIGHT = 0.12;
const MIDPOINT_OFFSET_MAX_RATIO = 0.18;

export function buildRootTopology(
  bounds: Bounds,
  nodes: PositionedNode[],
  edges: PositionedEdge[],
  options?: BuildOptions,
): {
  topology: RootTopologyPayload;
  areas: RootTopologyArea[];
  topologyHeat: RootTopologyHeatPayload;
} {
  const gridSize = options?.gridSize ?? suggestGridSize(nodes.length);
  const maxAreas = options?.maxAreas ?? DEFAULT_MAX_AREAS;
  const maxBundles = options?.maxBundles ?? DEFAULT_MAX_BUNDLES;
  const maxScaffoldPoints = options?.maxScaffoldPoints ?? DEFAULT_MAX_SCAFFOLD_POINTS;

  const nodeRegion = new Map<string, number>();
  const areaAccums = new Map<number, AreaAccum>();

  for (const node of nodes) {
    const { index, ix, iy, iz } = toRegionIndex(node, bounds, gridSize);
    nodeRegion.set(node.id, index);
    const existing = areaAccums.get(index);
    if (existing) {
      existing.count += 1;
      existing.sumX += node.x;
      existing.sumY += node.y;
      existing.sumZ += node.z;
      continue;
    }
    areaAccums.set(index, {
      index,
      ix,
      iy,
      iz,
      count: 1,
      edgeWeight: 0,
      sumX: node.x,
      sumY: node.y,
      sumZ: node.z,
      score: 0,
    });
  }

  const bundleAccums = aggregateBundleAccums(edges, nodeRegion, areaAccums);
  const selectedAreas = selectAreas(areaAccums, maxAreas);
  const areaSet = new Set(selectedAreas.map((area) => area.index));
  const totalNodes = Math.max(1, nodes.length);

  const areas: RootTopologyArea[] = selectedAreas.map((area) => ({
    id: `area_${area.index}`,
    octant: area.index,
    label: `region-${area.ix}-${area.iy}-${area.iz}`,
    x: area.sumX / area.count,
    y: area.sumY / area.count,
    z: area.sumZ / area.count,
    nodeCount: area.count,
    density: area.count / totalNodes,
  }));
  const areaByIndex = new Map<number, RootTopologyArea>(
    areas.map((area) => [area.octant, area]),
  );

  const center = {
    x: (bounds.minX + bounds.maxX) * 0.5,
    y: (bounds.minY + bounds.maxY) * 0.5,
    z: (bounds.minZ + bounds.maxZ) * 0.5,
  };
  const bundles = buildBundles(
    bundleAccums,
    areaSet,
    areaByIndex,
    center,
    maxBundles,
  );
  const stitchedBundles = stitchDisconnectedComponents(bundles, areas, center);

  const scaffoldPoints = sampleScaffoldPoints(
    stitchedBundles,
    areas,
    maxScaffoldPoints,
  );
  const topologyHeat = buildRootTopologyHeat(bounds, stitchedBundles);

  return {
    topology: {
      version: 1,
      bundles: stitchedBundles,
      scaffoldPoints,
      totalEdgeWeight: stitchedBundles.reduce((sum, b) => sum + b.weight, 0),
    },
    areas,
    topologyHeat,
  };
}

function suggestGridSize(nodeCount: number): number {
  if (nodeCount <= 8_000) return 8;
  if (nodeCount <= 50_000) return 10;
  return 12;
}

function toRegionIndex(
  node: Vec3,
  bounds: Bounds,
  gridSize: number,
): { index: number; ix: number; iy: number; iz: number } {
  const dx = Math.max(bounds.maxX - bounds.minX, 1e-6);
  const dy = Math.max(bounds.maxY - bounds.minY, 1e-6);
  const dz = Math.max(bounds.maxZ - bounds.minZ, 1e-6);
  const nx = THREEClamp((node.x - bounds.minX) / dx, 0, 0.999999);
  const ny = THREEClamp((node.y - bounds.minY) / dy, 0, 0.999999);
  const nz = THREEClamp((node.z - bounds.minZ) / dz, 0, 0.999999);
  const ix = Math.floor(nx * gridSize);
  const iy = Math.floor(ny * gridSize);
  const iz = Math.floor(nz * gridSize);
  const index = ix + iy * gridSize + iz * gridSize * gridSize;
  return { index, ix, iy, iz };
}

function aggregateBundleAccums(
  edges: PositionedEdge[],
  nodeRegion: Map<string, number>,
  areaAccums: Map<number, AreaAccum>,
): BundleAccum[] {
  const bundles = new Map<string, BundleAccum>();

  for (const edge of edges) {
    const a = nodeRegion.get(edge.parentId);
    const b = nodeRegion.get(edge.childId);
    if (a == null || b == null || a === b) continue;
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    const key = `${min}:${max}`;
    const weight = Math.max(edge.creditScore, 0.01);

    const areaA = areaAccums.get(min);
    const areaB = areaAccums.get(max);
    if (areaA) areaA.edgeWeight += weight;
    if (areaB) areaB.edgeWeight += weight;

    const existing = bundles.get(key);
    if (existing) {
      existing.count += 1;
      existing.weight += weight;
      existing.creditSum += edge.creditScore;
      continue;
    }
    bundles.set(key, {
      a: min,
      b: max,
      count: 1,
      weight,
      creditSum: edge.creditScore,
    });
  }

  return [...bundles.values()];
}

function selectAreas(
  areaAccums: Map<number, AreaAccum>,
  maxAreas: number,
): AreaAccum[] {
  const all = [...areaAccums.values()];
  if (all.length === 0) return [];

  const countMax = Math.max(1, ...all.map((area) => area.count));
  const edgeMax = Math.max(0.0001, ...all.map((area) => area.edgeWeight));
  for (const area of all) {
    const countNorm = area.count / countMax;
    const edgeNorm = area.edgeWeight / edgeMax;
    area.score = countNorm * 0.58 + edgeNorm * 0.42;
  }

  return all
    .sort((a, b) => {
      if (b.score === a.score) return b.count - a.count;
      return b.score - a.score;
    })
    .slice(0, maxAreas);
}

function buildBundles(
  bundleAccums: BundleAccum[],
  selectedAreaSet: Set<number>,
  areaByIndex: Map<number, RootTopologyArea>,
  center: Vec3,
  maxBundles: number,
): RootTopologyBundle[] {
  const sorted = bundleAccums
    .filter((bundle) => selectedAreaSet.has(bundle.a) && selectedAreaSet.has(bundle.b))
    .sort((a, b) => b.weight - a.weight);
  if (sorted.length === 0) return [];

  const weightMax = Math.max(0.0001, sorted[0].weight);
  const distances = sorted
    .slice(0, Math.min(80, sorted.length))
    .map((bundle) => {
      const a = areaByIndex.get(bundle.a);
      const b = areaByIndex.get(bundle.b);
      if (!a || !b) return 0;
      return distance(a, b);
    })
    .filter((value) => value > 0)
    .sort((a, b) => a - b);
  const medianDistance = distances.length > 0
    ? distances[Math.floor(distances.length * 0.5)]
    : 0;

  const out: RootTopologyBundle[] = [];
  for (let i = 0; i < sorted.length && out.length < maxBundles; i++) {
    const bundle = sorted[i];
    const start = areaByIndex.get(bundle.a);
    const end = areaByIndex.get(bundle.b);
    if (!start || !end) continue;

    const weightNorm = bundle.weight / weightMax;
    const dist = distance(start, end);
    if (i > 14 && weightNorm < 0.1) continue;
    if (
      medianDistance > 0 &&
      dist > medianDistance * 2.7 &&
      weightNorm < 0.22
    ) {
      continue;
    }

    const startPos = { x: start.x, y: start.y, z: start.z };
    const endPos = { x: end.x, y: end.y, z: end.z };
    const mid = getRaisedMidpoint(startPos, endPos, center, weightNorm);

    out.push({
      id: `bundle_${bundle.a}_${bundle.b}_${i}`,
      a: bundle.a,
      b: bundle.b,
      count: bundle.count,
      weight: bundle.weight,
      avgCredit: bundle.creditSum / Math.max(bundle.count, 1),
      path: [startPos, mid, endPos],
    });
  }

  return ensureConnectedByRealBundles(out, sorted, areaByIndex, center);
}

function sampleScaffoldPoints(
  bundles: RootTopologyBundle[],
  areas: RootTopologyArea[],
  maxPoints: number,
): RootTopologyPoint[] {
  const out: RootTopologyPoint[] = [];
  const areaMaxCount = Math.max(1, ...areas.map((area) => area.nodeCount));

  for (const area of areas) {
    const sizeNorm = Math.sqrt(area.nodeCount / areaMaxCount);
    const repeats = Math.max(2, Math.min(22, Math.floor(4 + sizeNorm * 14)));
    for (let i = 0; i < repeats && out.length < maxPoints; i++) {
      out.push({
        id: `${area.id}_${i}`,
        x: area.x,
        y: area.y,
        z: area.z,
      });
    }
  }

  if (bundles.length === 0 || out.length >= maxPoints) return out;

  const totalWeight = bundles.reduce((sum, bundle) => sum + bundle.weight, 0.0001);
  for (const bundle of bundles) {
    const share = bundle.weight / totalWeight;
    const budget = Math.max(4, Math.floor(share * Math.max(120, maxPoints - out.length)));
    for (let i = 0; i < budget && out.length < maxPoints; i++) {
      const t = budget <= 1 ? 0.5 : i / (budget - 1);
      const point = quadraticBezier(bundle.path[0], bundle.path[1], bundle.path[2], t);
      out.push({
        id: `${bundle.id}_${i}`,
        x: point.x,
        y: point.y,
        z: point.z,
      });
    }
    if (out.length >= maxPoints) break;
  }
  return out;
}

function getRaisedMidpoint(
  start: Vec3,
  end: Vec3,
  center: Vec3,
  normalizedWeight: number,
): Vec3 {
  const mx = (start.x + end.x) * 0.5;
  const my = (start.y + end.y) * 0.5;
  const mz = (start.z + end.z) * 0.5;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dz = end.z - start.z;
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const offset = Math.min(
    length * (MIDPOINT_OFFSET_BASE + normalizedWeight * MIDPOINT_OFFSET_WEIGHT),
    length * MIDPOINT_OFFSET_MAX_RATIO,
  );
  const cx = mx - center.x;
  const cy = my - center.y;
  const cz = mz - center.z;
  const cLen = Math.sqrt(cx * cx + cy * cy + cz * cz);
  if (cLen < 0.0001) {
    return { x: mx, y: my + offset * 0.8, z: mz };
  }
  const radial = offset * (0.7 + normalizedWeight * 0.25);
  return {
    x: mx + (cx / cLen) * radial,
    y: my + (cy / cLen) * radial,
    z: mz + (cz / cLen) * radial,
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

function distance(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function THREEClamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function stitchDisconnectedComponents(
  bundles: RootTopologyBundle[],
  areas: RootTopologyArea[],
  center: Vec3,
): RootTopologyBundle[] {
  if (areas.length <= 1) return bundles;
  const components = collectAreaComponents(areas, bundles);
  if (components.length <= 1) return bundles;

  const areaById = new Map(areas.map((area) => [area.octant, area]));
  const out = [...bundles];
  const base = new Set<number>(components[0]);

  const sortedWeights = [...bundles].map((bundle) => bundle.weight).sort((a, b) => b - a);
  const weightMax = sortedWeights[0] ?? 1;
  const medianWeight = sortedWeights[Math.floor(sortedWeights.length * 0.5)] ?? 1;
  const stitchWeight = Math.max(
    1,
    Math.max(weightMax * STITCH_WEIGHT_FACTOR, medianWeight * 1.45),
  );

  let stitchIndex = 0;
  for (let c = 1; c < components.length; c++) {
    const component = components[c];
    const bridgeCount = component.size > 6 && base.size > 6 ? 2 : 1;
    const usedBase = new Set<number>();
    const usedComponent = new Set<number>();

    for (let bridge = 0; bridge < bridgeCount; bridge++) {
      let bestA = -1;
      let bestB = -1;
      let bestDistance = Infinity;

      for (const aId of base) {
        if (usedBase.has(aId)) continue;
        const areaA = areaById.get(aId);
        if (!areaA) continue;
        for (const bId of component) {
          if (usedComponent.has(bId)) continue;
          const areaB = areaById.get(bId);
          if (!areaB) continue;
          const d = distance(areaA, areaB);
          if (d >= bestDistance) continue;
          bestDistance = d;
          bestA = aId;
          bestB = bId;
        }
      }

      if (bestA === -1 || bestB === -1) break;
      const areaA = areaById.get(bestA);
      const areaB = areaById.get(bestB);
      if (!areaA || !areaB) break;

      const startPos = { x: areaA.x, y: areaA.y, z: areaA.z };
      const endPos = { x: areaB.x, y: areaB.y, z: areaB.z };
      const mid = getRaisedMidpoint(startPos, endPos, center, 0.28);

      out.push({
        id: `stitch_${bestA}_${bestB}_${stitchIndex++}`,
        a: bestA,
        b: bestB,
        count: 1,
        weight: stitchWeight * (bridge === 0 ? 1 : 0.82),
        avgCredit: 0,
        path: [startPos, mid, endPos],
      });

      usedBase.add(bestA);
      usedComponent.add(bestB);
    }

    for (const id of component) {
      base.add(id);
    }
  }

  return out;
}

function collectAreaComponents(
  areas: RootTopologyArea[],
  bundles: RootTopologyBundle[],
): Array<Set<number>> {
  const adjacency = new Map<number, Set<number>>();
  for (const area of areas) {
    adjacency.set(area.octant, new Set<number>());
  }
  for (const bundle of bundles) {
    const a = adjacency.get(bundle.a) ?? new Set<number>();
    a.add(bundle.b);
    adjacency.set(bundle.a, a);
    const b = adjacency.get(bundle.b) ?? new Set<number>();
    b.add(bundle.a);
    adjacency.set(bundle.b, b);
  }

  const visited = new Set<number>();
  const components: Array<Set<number>> = [];

  for (const start of adjacency.keys()) {
    if (visited.has(start)) continue;
    const stack = [start];
    const component = new Set<number>();
    visited.add(start);

    while (stack.length > 0) {
      const current = stack.pop()!;
      component.add(current);
      const neighbors = adjacency.get(current);
      if (!neighbors) continue;
      for (const neighbor of neighbors) {
        if (visited.has(neighbor)) continue;
        visited.add(neighbor);
        stack.push(neighbor);
      }
    }
    components.push(component);
  }

  components.sort((a, b) => b.size - a.size);
  return components;
}

function ensureConnectedByRealBundles(
  selected: RootTopologyBundle[],
  candidates: BundleAccum[],
  areaByIndex: Map<number, RootTopologyArea>,
  center: Vec3,
): RootTopologyBundle[] {
  const result = [...selected];
  if (areaByIndex.size <= 1 || result.length === 0 || candidates.length === 0) {
    return result;
  }

  const areaIds = [...areaByIndex.keys()];
  const areas = [...areaByIndex.values()];
  const topWeight = Math.max(candidates[0]?.weight ?? 1, 1e-4);
  const used = new Set(result.map((bundle) => pairKey(bundle.a, bundle.b)));

  let guard = 0;
  while (guard++ < areaIds.length * 4) {
    const components = collectAreaComponents(areas, result);
    if (components.length <= 1) break;

    const componentByArea = new Map<number, number>();
    for (let i = 0; i < components.length; i++) {
      for (const areaId of components[i]) {
        componentByArea.set(areaId, i);
      }
    }

    let chosen: BundleAccum | null = null;
    for (const candidate of candidates) {
      const key = pairKey(candidate.a, candidate.b);
      if (used.has(key)) continue;
      const ca = componentByArea.get(candidate.a);
      const cb = componentByArea.get(candidate.b);
      if (ca == null || cb == null || ca === cb) continue;
      chosen = candidate;
      break;
    }

    if (!chosen) break;
    used.add(pairKey(chosen.a, chosen.b));

    const start = areaByIndex.get(chosen.a);
    const end = areaByIndex.get(chosen.b);
    if (!start || !end) continue;

    const startPos = { x: start.x, y: start.y, z: start.z };
    const endPos = { x: end.x, y: end.y, z: end.z };
    const weightNorm = Math.min(1, chosen.weight / topWeight);
    const mid = getRaisedMidpoint(startPos, endPos, center, weightNorm);
    const boostedWeight = Math.max(
      chosen.weight,
      topWeight * BACKFILL_WEIGHT_FLOOR_RATIO,
    );

    result.push({
      id: `bundle_backfill_${chosen.a}_${chosen.b}_${guard}`,
      a: chosen.a,
      b: chosen.b,
      count: chosen.count,
      weight: boostedWeight,
      avgCredit: chosen.creditSum / Math.max(chosen.count, 1),
      path: [startPos, mid, endPos],
    });
  }

  return result;
}

function pairKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}
