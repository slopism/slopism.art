export type Position3D = {
  x: number;
  y: number;
  z: number;
};

export type PlacementHint = {
  layoutX: number | null;
  layoutY: number | null;
  layoutZ: number | null;
  connectedness: number;
};

const MIN_ANCHOR_JITTER = 1.5;
const MAX_ANCHOR_JITTER = 8;
const MIN_SEGMENT_JITTER = 0.35;
const MAX_SEGMENT_JITTER = 4;
const MIN_LATERAL_JITTER = 0.6;
const MAX_LATERAL_JITTER = 6;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function randomSigned(magnitude: number): number {
  return (Math.random() - 0.5) * 2 * magnitude;
}

type UnitVec3 = { x: number; y: number; z: number };

function normalize(x: number, y: number, z: number): UnitVec3 {
  const len = Math.sqrt(x * x + y * y + z * z) || 1;
  return { x: x / len, y: y / len, z: z / len };
}

function orthonormalBasisFromDirection(
  ux: number,
  uy: number,
  uz: number,
): { v1: UnitVec3; v2: UnitVec3 } {
  // Pick a reference axis that is not parallel to the segment direction.
  const ref = Math.abs(uz) < 0.9
    ? { x: 0, y: 0, z: 1 }
    : { x: 0, y: 1, z: 0 };

  // v1 = normalize(u x ref)
  const c1x = uy * ref.z - uz * ref.y;
  const c1y = uz * ref.x - ux * ref.z;
  const c1z = ux * ref.y - uy * ref.x;
  const v1 = normalize(c1x, c1y, c1z);

  // v2 = normalize(u x v1)
  const c2x = uy * v1.z - uz * v1.y;
  const c2y = uz * v1.x - ux * v1.z;
  const c2z = ux * v1.y - uy * v1.x;
  const v2 = normalize(c2x, c2y, c2z);

  return { v1, v2 };
}

export function hasCoordinates(
  hint: PlacementHint | null,
): hint is PlacementHint & { layoutX: number; layoutY: number; layoutZ: number } {
  return !!hint
    && hint.layoutX !== null
    && hint.layoutY !== null
    && hint.layoutZ !== null
    && Number.isFinite(hint.layoutX)
    && Number.isFinite(hint.layoutY)
    && Number.isFinite(hint.layoutZ);
}

export function estimateFromAnchor(
  hint: PlacementHint | null,
): Position3D | null {
  if (!hasCoordinates(hint)) return null;
  const jitter = clamp(
    2.25 + Math.log1p(Math.max(1, hint.connectedness)),
    MIN_ANCHOR_JITTER,
    MAX_ANCHOR_JITTER,
  );
  return {
    x: hint.layoutX + randomSigned(jitter),
    y: hint.layoutY + randomSigned(jitter),
    z: hint.layoutZ + randomSigned(jitter),
  };
}

export function estimateBetweenEndpoints(
  parentHint: PlacementHint | null,
  childHint: PlacementHint | null,
): Position3D | null {
  if (!hasCoordinates(parentHint) || !hasCoordinates(childHint)) return null;

  const parentWeight = Math.max(1, parentHint.connectedness);
  const childWeight = Math.max(1, childHint.connectedness);
  const t = childWeight / (parentWeight + childWeight);

  const dx = childHint.layoutX - parentHint.layoutX;
  const dy = childHint.layoutY - parentHint.layoutY;
  const dz = childHint.layoutZ - parentHint.layoutZ;
  const segmentLength = Math.sqrt(dx * dx + dy * dy + dz * dz);

  const jitterAlongSegment = clamp(
    segmentLength * 0.08,
    MIN_SEGMENT_JITTER,
    MAX_SEGMENT_JITTER,
  );
  const offsetAlong = randomSigned(jitterAlongSegment);
  const lateralJitter = clamp(
    segmentLength * 0.14,
    MIN_LATERAL_JITTER,
    MAX_LATERAL_JITTER,
  );

  if (segmentLength > 0.0001) {
    const ux = dx / segmentLength;
    const uy = dy / segmentLength;
    const uz = dz / segmentLength;
    const { v1, v2 } = orthonormalBasisFromDirection(ux, uy, uz);
    const lateralA = randomSigned(lateralJitter);
    const lateralB = randomSigned(lateralJitter);
    return {
      x:
        parentHint.layoutX
        + dx * t
        + ux * offsetAlong
        + v1.x * lateralA
        + v2.x * lateralB,
      y:
        parentHint.layoutY
        + dy * t
        + uy * offsetAlong
        + v1.y * lateralA
        + v2.y * lateralB,
      z:
        parentHint.layoutZ
        + dz * t
        + uz * offsetAlong
        + v1.z * lateralA
        + v2.z * lateralB,
    };
  }

  return {
    x: parentHint.layoutX + randomSigned(MIN_SEGMENT_JITTER),
    y: parentHint.layoutY + randomSigned(MIN_SEGMENT_JITTER),
    z: parentHint.layoutZ + randomSigned(MIN_SEGMENT_JITTER),
  };
}

export function estimateFromPairOrAnchor(
  parentHint: PlacementHint | null,
  childHint: PlacementHint | null,
): Position3D | null {
  const between = estimateBetweenEndpoints(parentHint, childHint);
  if (between) return between;

  if (hasCoordinates(parentHint)) return estimateFromAnchor(parentHint);
  if (hasCoordinates(childHint)) return estimateFromAnchor(childHint);
  return null;
}
