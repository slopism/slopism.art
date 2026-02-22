import type { OctreeCell, OctreeCellPosition } from "../types";
import type { OctreeSectionEdgeSegment } from "../layers/OctreeSectionEdgesLayer";

export type SectionEdgeResponse = {
  sourceId: string;
  targetId: string;
  creditScore: number;
};

const MIN_SECTION_RADIUS = 20;
const MAX_SECTION_RADIUS = 280;
const ORBIT_RADIUS_MUL = 0.5;

export type SectionSamplingSettings = {
  startZoom: number;
  radiusMul: number;
  radiusMin: number;
  radiusMax: number;
  frontBias: number;
};

export type CutWallSamplingSettings = {
  enabled: boolean;
  radius: number;
  wallThickness: number;
  wedgeCos: number;
  taper: number;
  frontBias: number;
};

const DEFAULT_SAMPLING_SETTINGS: SectionSamplingSettings = {
  startZoom: 1,
  radiusMul: ORBIT_RADIUS_MUL,
  radiusMin: MIN_SECTION_RADIUS,
  radiusMax: MAX_SECTION_RADIUS,
  frontBias: -1,
};

const DEFAULT_CUT_WALL_SETTINGS: CutWallSamplingSettings = {
  enabled: false,
  radius: 1,
  wallThickness: 1,
  wedgeCos: -1,
  taper: 1,
  frontBias: -1,
};

export function selectSectionPoints(
  cells: OctreeCell[],
  camera: { x: number; y: number; z: number },
  pivot: { x: number; y: number; z: number },
  maxPoints: number,
  zoomLevel: number,
  settings?: SectionSamplingSettings,
): OctreeCellPosition[] {
  if (cells.length === 0 || maxPoints <= 0) return [];
  const cfg = settings ?? DEFAULT_SAMPLING_SETTINGS;
  if (zoomLevel < cfg.startZoom) return [];
  const orbitDx = camera.x - pivot.x;
  const orbitDy = camera.y - pivot.y;
  const orbitDz = camera.z - pivot.z;
  const orbitDistance = Math.sqrt(
    orbitDx * orbitDx + orbitDy * orbitDy + orbitDz * orbitDz,
  );
  const radius = clamp(
    orbitDistance * cfg.radiusMul,
    cfg.radiusMin,
    cfg.radiusMax,
  );
  const radius2 = radius * radius;
  const viewDx = pivot.x - camera.x;
  const viewDy = pivot.y - camera.y;
  const viewDz = pivot.z - camera.z;
  const viewLen = Math.sqrt(viewDx * viewDx + viewDy * viewDy + viewDz * viewDz);
  const vnx = viewLen > 1e-6 ? viewDx / viewLen : 0;
  const vny = viewLen > 1e-6 ? viewDy / viewLen : 0;
  const vnz = viewLen > 1e-6 ? viewDz / viewLen : 0;
  const byId = new Map<string, { pos: OctreeCellPosition; d2: number }>();

  for (const cell of cells) {
    for (const p of cell.positions) {
      const dx = p.x - camera.x;
      const dy = p.y - camera.y;
      const dz = p.z - camera.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > radius2) continue;
      if (cfg.frontBias > -0.999) {
        const invLen = 1 / Math.sqrt(Math.max(d2, 1e-6));
        const viewDot = (dx * vnx + dy * vny + dz * vnz) * invLen;
        if (viewDot < cfg.frontBias) continue;
      }
      const current = byId.get(p.id);
      if (!current || d2 < current.d2) {
        byId.set(p.id, { pos: p, d2 });
      }
    }
  }

  if (byId.size === 0) return [];
  return Array.from(byId.values())
    .sort((a, b) => {
      if (a.pos.isBoundary !== b.pos.isBoundary) {
        return a.pos.isBoundary ? -1 : 1;
      }
      return a.d2 - b.d2;
    })
    .slice(0, maxPoints)
    .map((entry) => entry.pos);
}

export function filterPointsForCutWall(
  points: OctreeCellPosition[],
  camera: { x: number; y: number; z: number },
  chainPath: Array<{ x: number; y: number; z: number }>,
  maxPoints: number,
  settings?: CutWallSamplingSettings,
): OctreeCellPosition[] {
  if (points.length === 0 || maxPoints <= 0) return [];
  const cfg = settings ?? DEFAULT_CUT_WALL_SETTINGS;
  if (!cfg.enabled || chainPath.length < 2) {
    return points.slice(0, maxPoints);
  }

  const center = computeCenter(chainPath);
  const axis = normalize({
    x: camera.x - center.x,
    y: camera.y - center.y,
    z: camera.z - center.z,
  });
  const scored: Array<{ pos: OctreeCellPosition; score: number }> = [];

  for (const point of points) {
    const nearest = nearestSegment(point, chainPath);
    if (!nearest) continue;
    const t = nearest.pathT;
    const endBlend = smoothstep(0, 0.32, t) * smoothstep(0, 0.32, 1 - t);
    const radius = cfg.radius * lerp(cfg.taper, 1, endBlend);
    const wallDistance = Math.abs(nearest.distance - radius);
    if (wallDistance > cfg.wallThickness) continue;

    const radial = normalize({
      x: point.x - nearest.proj.x,
      y: point.y - nearest.proj.y,
      z: point.z - nearest.proj.z,
    });
    const front = radial.x * axis.x + radial.y * axis.y + radial.z * axis.z;
    if (front < cfg.wedgeCos) continue;
    if (front < cfg.frontBias) continue;

    const score = wallDistance + (1 - front) * radius * 0.35;
    scored.push({ pos: point, score });
  }

  if (scored.length < Math.max(12, Math.floor(maxPoints * 0.22))) {
    const loose = gatherLooseCutPoints(points, chainPath, cfg, axis);
    for (const entry of loose) scored.push(entry);
  }

  if (scored.length === 0) return [];
  const byId = new Map<string, { pos: OctreeCellPosition; score: number }>();
  for (const entry of scored) {
    const current = byId.get(entry.pos.id);
    if (!current || entry.score < current.score) {
      byId.set(entry.pos.id, entry);
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => {
      if (a.pos.isBoundary !== b.pos.isBoundary) {
        return a.pos.isBoundary ? -1 : 1;
      }
      return a.score - b.score;
    })
    .slice(0, maxPoints)
    .map((entry) => entry.pos);
}

function gatherLooseCutPoints(
  points: OctreeCellPosition[],
  chainPath: Array<{ x: number; y: number; z: number }>,
  cfg: CutWallSamplingSettings,
  axis: { x: number; y: number; z: number },
): Array<{ pos: OctreeCellPosition; score: number }> {
  const out: Array<{ pos: OctreeCellPosition; score: number }> = [];
  const looseWall = cfg.wallThickness * 2.4;
  for (const point of points) {
    const nearest = nearestSegment(point, chainPath);
    if (!nearest) continue;
    const t = nearest.pathT;
    const endBlend = smoothstep(0, 0.32, t) * smoothstep(0, 0.32, 1 - t);
    const radius = cfg.radius * lerp(cfg.taper, 1, endBlend);
    if (nearest.distance > radius + looseWall) continue;
    const radial = normalize({
      x: point.x - nearest.proj.x,
      y: point.y - nearest.proj.y,
      z: point.z - nearest.proj.z,
    });
    const front = radial.x * axis.x + radial.y * axis.y + radial.z * axis.z;
    if (front < cfg.wedgeCos - 0.12) continue;
    if (front < cfg.frontBias - 0.12) continue;
    const score = Math.abs(nearest.distance - radius) * 0.75 + (1 - front) * radius * 0.45 + 0.5;
    out.push({ pos: point, score });
  }
  return out;
}

export function buildSectionEdgeSegments(
  points: OctreeCellPosition[],
  edges: SectionEdgeResponse[],
  maxSegments: number,
): OctreeSectionEdgeSegment[] {
  if (points.length === 0 || edges.length === 0 || maxSegments <= 0) return [];
  const pointsById = new Map(points.map((p) => [p.id, p]));
  const segments: OctreeSectionEdgeSegment[] = [];

  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    const a = pointsById.get(edge.sourceId);
    const b = pointsById.get(edge.targetId);
    if (!a || !b) continue;
    segments.push({
      id: `s_${edge.sourceId}_${edge.targetId}_${i}`,
      sourceId: edge.sourceId,
      targetId: edge.targetId,
      creditScore: edge.creditScore,
      ax: a.x,
      ay: a.y,
      az: a.z,
      bx: b.x,
      by: b.y,
      bz: b.z,
    });
  }

  return segments
    .sort((a, b) => b.creditScore - a.creditScore)
    .slice(0, maxSegments);
}

export function createSectionNodeKey(
  points: OctreeCellPosition[],
  maxIds: number,
): { key: string; ids: string[] } {
  if (points.length < 2 || maxIds <= 1) return { key: "", ids: [] };
  const ids = points
    .slice(0, maxIds)
    .map((p) => p.id)
    .sort();
  if (ids.length < 2) return { key: "", ids: [] };
  return { key: ids.join("|"), ids };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(edge1 - edge0, 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

function computeCenter(points: Array<{ x: number; y: number; z: number }>): { x: number; y: number; z: number } {
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
    sz += p.z;
  }
  const inv = 1 / points.length;
  return { x: sx * inv, y: sy * inv, z: sz * inv };
}

function nearestSegment(
  point: { x: number; y: number; z: number },
  chainPath: Array<{ x: number; y: number; z: number }>,
): {
  distance: number;
  proj: { x: number; y: number; z: number };
  pathT: number;
} | null {
  if (chainPath.length < 2) return null;
  let bestD2 = Number.POSITIVE_INFINITY;
  let bestProj = { x: 0, y: 0, z: 0 };
  let bestPathT = 0;
  const segCount = chainPath.length - 1;

  for (let i = 0; i < segCount; i++) {
    const a = chainPath[i];
    const b = chainPath[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const apx = point.x - a.x;
    const apy = point.y - a.y;
    const apz = point.z - a.z;
    const denom = abx * abx + aby * aby + abz * abz;
    const t = denom > 1e-8
      ? clamp((apx * abx + apy * aby + apz * abz) / denom, 0, 1)
      : 0;
    const proj = {
      x: a.x + abx * t,
      y: a.y + aby * t,
      z: a.z + abz * t,
    };
    const dx = point.x - proj.x;
    const dy = point.y - proj.y;
    const dz = point.z - proj.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestProj = proj;
      bestPathT = (i + t) / segCount;
    }
  }

  if (!Number.isFinite(bestD2)) return null;
  return {
    distance: Math.sqrt(bestD2),
    proj: bestProj,
    pathT: bestPathT,
  };
}

function normalize(v: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
  const len = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  if (len < 1e-8) return { x: 0, y: 0, z: 1 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}
