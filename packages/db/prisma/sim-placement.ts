export type SimPlacementHint = {
  layoutX: number | null;
  layoutY: number | null;
  layoutZ: number | null;
  connectedness: number;
  parentCentroid: Position3D | null;
  childCentroid: Position3D | null;
};

export type Position3D = {
  x: number;
  y: number;
  z: number;
};

const MIN_ANCHOR_JITTER = 1.5;
const MAX_ANCHOR_JITTER = 8;
const MIN_DIRECTIONAL_STEP = 10;
const MAX_DIRECTIONAL_STEP = 26;
const MIN_DIRECTIONAL_JITTER = 0.8;
const MAX_DIRECTIONAL_JITTER = 4.5;
const MIN_DIRECTIONAL_BEND = 0.05;
const MAX_DIRECTIONAL_BEND = 0.18;
const MIN_SEGMENT_JITTER = 0.35;
const MAX_SEGMENT_JITTER = 4;
const MIN_LATERAL_JITTER = 0.6;
const MAX_LATERAL_JITTER = 6;

type DirectionMode = "append" | "prepend" | "ambient";

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function randomSigned(magnitude: number, rng: () => number): number {
  return (rng() - 0.5) * 2 * magnitude;
}

function normalize(x: number, y: number, z: number) {
  const length = Math.sqrt(x * x + y * y + z * z) || 1;
  return { x: x / length, y: y / length, z: z / length };
}

function orthonormalBasisFromDirection(ux: number, uy: number, uz: number) {
  const ref = Math.abs(uz) < 0.9
    ? { x: 0, y: 0, z: 1 }
    : { x: 0, y: 1, z: 0 };
  const v1 = normalize(
    uy * ref.z - uz * ref.y,
    uz * ref.x - ux * ref.z,
    ux * ref.y - uy * ref.x,
  );
  const v2 = normalize(
    uy * v1.z - uz * v1.y,
    uz * v1.x - ux * v1.z,
    ux * v1.y - uy * v1.x,
  );
  return { v1, v2 };
}

function negate(vector: { x: number; y: number; z: number }) {
  return { x: -vector.x, y: -vector.y, z: -vector.z };
}

function directionFromHint(
  hint: SimPlacementHint & { layoutX: number; layoutY: number; layoutZ: number },
) {
  const parent = hint.parentCentroid;
  const child = hint.childCentroid;

  if (parent && child) {
    const dx = child.x - parent.x;
    const dy = child.y - parent.y;
    const dz = child.z - parent.z;
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (length > 0.0001) return normalize(dx, dy, dz);
  }

  if (parent) {
    const dx = hint.layoutX - parent.x;
    const dy = hint.layoutY - parent.y;
    const dz = hint.layoutZ - parent.z;
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (length > 0.0001) return normalize(dx, dy, dz);
  }

  if (child) {
    const dx = child.x - hint.layoutX;
    const dy = child.y - hint.layoutY;
    const dz = child.z - hint.layoutZ;
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (length > 0.0001) return normalize(dx, dy, dz);
  }

  return null;
}

function estimateAlongDirectionWithRng(
  hint: SimPlacementHint & { layoutX: number; layoutY: number; layoutZ: number },
  direction: { x: number; y: number; z: number },
  rng: () => number,
): Position3D {
  const step = clamp(
    8 + Math.log1p(Math.max(1, hint.connectedness)) * 4,
    MIN_DIRECTIONAL_STEP,
    MAX_DIRECTIONAL_STEP,
  );
  const bentDirection = bendDirectionWithRng(direction, hint.connectedness, rng);
  const forwardJitter = clamp(step * 0.18, MIN_DIRECTIONAL_JITTER, MAX_DIRECTIONAL_JITTER);
  const lateralJitter = clamp(step * 0.08, MIN_DIRECTIONAL_JITTER, MAX_DIRECTIONAL_JITTER);
  const { v1, v2 } = orthonormalBasisFromDirection(
    bentDirection.x,
    bentDirection.y,
    bentDirection.z,
  );
  const forward = step + randomSigned(forwardJitter, rng);
  const lateralA = randomSigned(lateralJitter, rng);
  const lateralB = randomSigned(lateralJitter, rng);

  return {
    x:
      hint.layoutX
      + bentDirection.x * forward
      + v1.x * lateralA
      + v2.x * lateralB,
    y:
      hint.layoutY
      + bentDirection.y * forward
      + v1.y * lateralA
      + v2.y * lateralB,
    z:
      hint.layoutZ
      + bentDirection.z * forward
      + v1.z * lateralA
      + v2.z * lateralB,
  };
}

function bendDirectionWithRng(
  direction: { x: number; y: number; z: number },
  connectedness: number,
  rng: () => number,
) {
  const bend = clamp(
    0.18 - Math.log1p(Math.max(1, connectedness)) * 0.025,
    MIN_DIRECTIONAL_BEND,
    MAX_DIRECTIONAL_BEND,
  );
  const { v1, v2 } = orthonormalBasisFromDirection(direction.x, direction.y, direction.z);
  return normalize(
    direction.x + v1.x * randomSigned(bend, rng) + v2.x * randomSigned(bend, rng),
    direction.y + v1.y * randomSigned(bend, rng) + v2.y * randomSigned(bend, rng),
    direction.z + v1.z * randomSigned(bend, rng) + v2.z * randomSigned(bend, rng),
  );
}

function hasCoordinates(
  hint: SimPlacementHint | null,
): hint is SimPlacementHint & { layoutX: number; layoutY: number; layoutZ: number } {
  return !!hint
    && hint.layoutX !== null
    && hint.layoutY !== null
    && hint.layoutZ !== null
    && Number.isFinite(hint.layoutX)
    && Number.isFinite(hint.layoutY)
    && Number.isFinite(hint.layoutZ);
}

export function estimateFromAnchorWithRng(
  hint: SimPlacementHint | null,
  rng: () => number,
  mode: DirectionMode = "ambient",
): Position3D | null {
  if (!hasCoordinates(hint)) return null;
  if (mode !== "ambient") {
    const baseDirection = directionFromHint(hint);
    if (baseDirection) {
      const direction = mode === "prepend" ? negate(baseDirection) : baseDirection;
      return estimateAlongDirectionWithRng(hint, direction, rng);
    }
  }
  const jitter = clamp(
    2.25 + Math.log1p(Math.max(1, hint.connectedness)),
    MIN_ANCHOR_JITTER,
    MAX_ANCHOR_JITTER,
  );
  return {
    x: hint.layoutX + randomSigned(jitter, rng),
    y: hint.layoutY + randomSigned(jitter, rng),
    z: hint.layoutZ + randomSigned(jitter, rng),
  };
}

export function estimateFromPairOrAnchorWithRng(
  parentHint: SimPlacementHint | null,
  childHint: SimPlacementHint | null,
  rng: () => number,
): Position3D | null {
  if (hasCoordinates(parentHint) && hasCoordinates(childHint)) {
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
      const offsetAlong = randomSigned(jitterAlongSegment, rng);
      const lateralA = randomSigned(lateralJitter, rng);
      const lateralB = randomSigned(lateralJitter, rng);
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
  }

  if (hasCoordinates(parentHint)) return estimateFromAnchorWithRng(parentHint, rng, "append");
  if (hasCoordinates(childHint)) return estimateFromAnchorWithRng(childHint, rng, "prepend");
  return null;
}
