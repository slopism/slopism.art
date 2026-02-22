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

const DEFAULT_SAMPLING_SETTINGS: SectionSamplingSettings = {
  startZoom: 1,
  radiusMul: ORBIT_RADIUS_MUL,
  radiusMin: MIN_SECTION_RADIUS,
  radiusMax: MAX_SECTION_RADIUS,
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
