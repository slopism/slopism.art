import type { OctreeCellPosition } from "../../types";

export type SegmentPoint = { x: number; y: number; z: number };

export function prioritizeByChainProximity(
  points: OctreeCellPosition[],
  chainPath: SegmentPoint[],
  focusRadius2: number,
): OctreeCellPosition[] {
  const near: OctreeCellPosition[] = [];
  const far: OctreeCellPosition[] = [];
  for (const point of points) {
    if (distanceToPath2(point, chainPath) <= focusRadius2) near.push(point);
    else far.push(point);
  }
  return near.concat(far);
}

export function chainInfluence(
  point: SegmentPoint,
  chainPath: SegmentPoint[],
  radius: number,
): number {
  if (chainPath.length < 2 || radius <= 0) return 0;
  const d2 = distanceToPath2(point, chainPath);
  const radius2 = radius * radius;
  if (d2 >= radius2) return 0;
  const t = 1 - Math.sqrt(d2) / radius;
  return t * t;
}

function distanceToPath2(point: SegmentPoint, chainPath: SegmentPoint[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < chainPath.length - 1; i++) {
    const a = chainPath[i];
    const b = chainPath[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const apx = point.x - a.x;
    const apy = point.y - a.y;
    const apz = point.z - a.z;
    const len2 = abx * abx + aby * aby + abz * abz;
    const t = len2 > 1e-6
      ? clamp((apx * abx + apy * aby + apz * abz) / len2, 0, 1)
      : 0;
    const dx = apx - abx * t;
    const dy = apy - aby * t;
    const dz = apz - abz * t;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < best) best = d2;
  }
  return best;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
