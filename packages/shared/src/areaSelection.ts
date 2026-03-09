export type MacroAreaLike = {
  id: string;
  label?: string;
  nodeCount: number;
  density: number;
  x: number;
  y: number;
  z: number;
};

type SpatialPoint = { x: number; y: number; z: number };

const DEFAULT_LIMIT = 6;
const DEFAULT_MIN_NODE_COUNT = 8;
const ANCHOR_COUNT = 2;
const ANCHOR_MIN_DISTANCE_RATIO = 0.18;
const SATELLITE_MIN_NODE_COUNT = 1;
const SATELLITE_DISTANCE_RATIO = 0.26;
const OUTER_SHELL_MIN_RADIUS_RATIO = 0.48;
const OUTER_SHELL_RADIUS_QUANTILE = 0.82;

function distanceSquared(a: SpatialPoint, b: SpatialPoint): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
}

function meanCenter(areas: MacroAreaLike[]): SpatialPoint {
  if (areas.length === 0) return { x: 0, y: 0, z: 0 };
  let totalWeight = 0;
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  for (const area of areas) {
    const weight = Math.max(1, area.nodeCount);
    totalWeight += weight;
    sumX += area.x * weight;
    sumY += area.y * weight;
    sumZ += area.z * weight;
  }
  return {
    x: sumX / totalWeight,
    y: sumY / totalWeight,
    z: sumZ / totalWeight,
  };
}

export function macroAreaStrength(area: MacroAreaLike): number {
  const size = Math.log1p(area.nodeCount);
  const density = Math.sqrt(Math.max(area.density, 0)) * 6;
  const stability = Math.min(1, area.nodeCount / 14);
  return (size * 0.72 + density * 0.28) * Math.max(0.2, stability);
}

function normalizedRadius(
  area: MacroAreaLike,
  center: SpatialPoint,
  maxDistance: number,
): number {
  if (maxDistance <= 1e-6) return 0;
  return Math.sqrt(distanceSquared(area, center)) / maxDistance;
}

function quantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * q)));
  return sorted[index];
}

function normalizedStrength(
  area: MacroAreaLike,
  maxStrength: number,
): number {
  if (maxStrength <= 1e-6) return 0;
  return macroAreaStrength(area) / maxStrength;
}

function satelliteScore(
  area: MacroAreaLike,
  center: SpatialPoint,
  maxDistance: number,
  maxStrength: number,
): number {
  return normalizedRadius(area, center, maxDistance) * 0.85
    + normalizedStrength(area, maxStrength) * 0.15;
}

function nearestSelectedDistance(
  area: MacroAreaLike,
  selected: MacroAreaLike[],
): number {
  if (selected.length === 0) return Number.POSITIVE_INFINITY;
  let best = Number.POSITIVE_INFINITY;
  for (const chosen of selected) {
    const dist = Math.sqrt(distanceSquared(area, chosen));
    if (dist < best) best = dist;
  }
  return best;
}

export function selectMacroAreas<T extends MacroAreaLike>(
  input: T[],
  options?: {
    limit?: number;
    minNodeCount?: number;
  },
): T[] {
  const limit = Math.max(1, options?.limit ?? DEFAULT_LIMIT);
  const minNodeCount = Math.max(1, options?.minNodeCount ?? DEFAULT_MIN_NODE_COUNT);
  const anchorPool = input.filter((area) => area.nodeCount >= minNodeCount);
  const anchorsEligible = anchorPool.length >= Math.min(limit, ANCHOR_COUNT) ? anchorPool : input;
  const areas = [...input];
  if (areas.length <= limit) {
    return [...areas].sort((a, b) => macroAreaStrength(b) - macroAreaStrength(a));
  }

  const center = meanCenter(areas);
  const maxDistance = Math.max(
    1,
    ...areas.map((area) => Math.sqrt(distanceSquared(area, center))),
  );
  const maxStrength = Math.max(1, ...areas.map((area) => macroAreaStrength(area)));
  const anchorMinDistance = maxDistance * ANCHOR_MIN_DISTANCE_RATIO;
  const satelliteMinDistance = maxDistance * SATELLITE_DISTANCE_RATIO;
  const targetAnchorCount = Math.min(limit, ANCHOR_COUNT);

  const byStrength = [...anchorsEligible].sort((a, b) => macroAreaStrength(b) - macroAreaStrength(a));
  const anchors: T[] = [];
  const [firstAnchor] = byStrength;
  if (firstAnchor) {
    anchors.push(firstAnchor);
  }

  while (anchors.length < targetAnchorCount) {
    const bestFar = byStrength.find((candidate) =>
      !anchors.some((chosen) => chosen.id === candidate.id)
      && anchors.every(
        (chosen) => Math.sqrt(distanceSquared(candidate, chosen)) >= anchorMinDistance,
      ),
    );
    const fallback = byStrength.find((candidate) =>
      !anchors.some((chosen) => chosen.id === candidate.id),
    );
    const nextAnchor = bestFar ?? fallback;
    if (!nextAnchor) break;
    anchors.push(nextAnchor);
  }

  const radialValues = areas.map((area) => normalizedRadius(area, center, maxDistance));
  const shellThreshold = Math.max(
    OUTER_SHELL_MIN_RADIUS_RATIO,
    quantile(radialValues, OUTER_SHELL_RADIUS_QUANTILE),
  );
  const outerShell = areas.filter((area) => {
    if (anchors.some((anchor) => anchor.id === area.id)) return false;
    if (area.nodeCount < SATELLITE_MIN_NODE_COUNT) return false;
    return normalizedRadius(area, center, maxDistance) >= shellThreshold;
  });
  const satellitePool = outerShell.length >= Math.max(1, limit - anchors.length)
    ? outerShell
    : areas.filter((area) =>
      !anchors.some((anchor) => anchor.id === area.id)
      && area.nodeCount >= SATELLITE_MIN_NODE_COUNT,
    );

  const selected = [...anchors];
  const chosenIds = new Set(selected.map((area) => area.id));

  while (selected.length < limit) {
    const candidates = satellitePool.filter((area) => !chosenIds.has(area.id));
    if (candidates.length === 0) break;

    const acceptable = candidates.filter(
      (area) => nearestSelectedDistance(area, selected) >= satelliteMinDistance,
    );
    const pool = acceptable.length > 0 ? acceptable : candidates;

    pool.sort((a, b) => {
      const distA = Math.min(1, nearestSelectedDistance(a, selected) / maxDistance);
      const distB = Math.min(1, nearestSelectedDistance(b, selected) / maxDistance);
      const scoreA = distA * 0.8 + satelliteScore(a, center, maxDistance, maxStrength) * 0.2;
      const scoreB = distB * 0.8 + satelliteScore(b, center, maxDistance, maxStrength) * 0.2;
      return scoreB - scoreA;
    });

    const [next] = pool;
    if (!next) break;
    selected.push(next);
    chosenIds.add(next.id);
  }

  return selected;
}
