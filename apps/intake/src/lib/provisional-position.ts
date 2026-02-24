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

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function randomSigned(magnitude: number): number {
  return (Math.random() - 0.5) * 2 * magnitude;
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
  const offset = randomSigned(jitterAlongSegment);

  if (segmentLength > 0.0001) {
    const ux = dx / segmentLength;
    const uy = dy / segmentLength;
    const uz = dz / segmentLength;
    return {
      x: parentHint.layoutX + dx * t + ux * offset,
      y: parentHint.layoutY + dy * t + uy * offset,
      z: parentHint.layoutZ + dz * t + uz * offset,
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
