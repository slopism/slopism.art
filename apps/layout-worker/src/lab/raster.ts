import type { LayoutResult, LayoutView } from "./types.js";

export interface DensityImage {
  size: number;
  data: Float32Array;
}

type ProjectedPoint = {
  id: string;
  x: number;
  y: number;
  depth: number;
  fixed: boolean;
};

function rotatePoint(
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
): { x: number; y: number; z: number } {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const x1 = x * cy - z * sy;
  const z1 = x * sy + z * cy;
  const y2 = y * cp - z1 * sp;
  const z2 = y * sp + z1 * cp;
  return { x: x1, y: y2, z: z2 };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function fitProjectedPoints(result: LayoutResult, view: LayoutView, size: number): ProjectedPoint[] {
  const rotated = result.nodes.map((node) => {
    const p = rotatePoint(node.x, node.y, node.z, view.yaw, view.pitch);
    return { ...node, ...p };
  });

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const point of rotated) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
  }

  const spanX = Math.max(1e-6, maxX - minX);
  const spanY = Math.max(1e-6, maxY - minY);
  const usable = size * 0.78;
  const scale = usable / Math.max(spanX, spanY);
  const offsetX = size / 2 - ((minX + maxX) / 2) * scale;
  const offsetY = size / 2 - ((minY + maxY) / 2) * scale;

  return rotated.map((point) => ({
    id: point.id,
    x: point.x * scale + offsetX,
    y: point.y * scale + offsetY,
    depth: point.z,
    fixed: point.fixed,
  }));
}

function plotDisk(
  image: Float32Array,
  size: number,
  cx: number,
  cy: number,
  radius: number,
  weight: number,
) {
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(size - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(size - 1, Math.ceil(cy + radius));
  const radiusSq = radius * radius;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq > radiusSq) continue;
      const falloff = 1 - distanceSq / radiusSq;
      image[y * size + x] += weight * falloff;
    }
  }
}

function plotLine(
  image: Float32Array,
  size: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  weight: number,
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  const radius = 0.9;
  for (let step = 0; step <= steps; step++) {
    const t = step / steps;
    plotDisk(
      image,
      size,
      x1 + dx * t,
      y1 + dy * t,
      radius,
      weight,
    );
  }
}

export function renderLayoutDensity(
  result: LayoutResult,
  view: LayoutView,
  size = 160,
): DensityImage {
  const image = new Float32Array(size * size);
  const active = new Set(result.activeEdgeIds);
  const points = fitProjectedPoints(result, view, size);
  const pointMap = new Map(points.map((point) => [point.id, point]));

  for (const edge of result.edges) {
    const a = pointMap.get(edge.parentId);
    const b = pointMap.get(edge.childId);
    if (!a || !b) continue;
    const weight = active.has(edge.id) ? 0.32 : 0.045;
    plotLine(image, size, a.x, a.y, b.x, b.y, weight);
  }

  const sorted = [...points].sort((a, b) => a.depth - b.depth);
  for (const point of sorted) {
    plotDisk(
      image,
      size,
      point.x,
      point.y,
      point.fixed ? 2.2 : 1.4,
      point.fixed ? 0.34 : 0.18,
    );
  }

  return normalizeDensity({ size, data: image });
}

export function normalizeDensity(image: DensityImage): DensityImage {
  let maxValue = 0;
  for (const value of image.data) {
    maxValue = Math.max(maxValue, value);
  }
  if (maxValue <= 1e-9) {
    return {
      size: image.size,
      data: new Float32Array(image.data.length),
    };
  }

  const normalized = new Float32Array(image.data.length);
  for (let i = 0; i < image.data.length; i++) {
    normalized[i] = clamp(image.data[i] / maxValue, 0, 1);
  }
  return { size: image.size, data: normalized };
}

export function blurDensity(image: DensityImage, radius = 2): DensityImage {
  if (radius <= 0) return image;
  const size = image.size;
  const temp = new Float32Array(image.data.length);
  const output = new Float32Array(image.data.length);
  const width = radius * 2 + 1;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      let count = 0;
      for (let k = -radius; k <= radius; k++) {
        const sampleX = clamp(x + k, 0, size - 1);
        sum += image.data[y * size + sampleX];
        count++;
      }
      temp[y * size + x] = sum / count;
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      let count = 0;
      for (let k = -radius; k <= radius; k++) {
        const sampleY = clamp(y + k, 0, size - 1);
        sum += temp[sampleY * size + x];
        count++;
      }
      output[y * size + x] = sum / count;
    }
  }

  return normalizeDensity({ size, data: output });
}

export function thresholdDensity(image: DensityImage, cutoff = 0.12): Uint8Array {
  const mask = new Uint8Array(image.data.length);
  for (let i = 0; i < image.data.length; i++) {
    mask[i] = image.data[i] >= cutoff ? 1 : 0;
  }
  return mask;
}

export function continuousIoU(a: DensityImage, b: DensityImage): number {
  let overlap = 0;
  let union = 0;
  for (let i = 0; i < a.data.length; i++) {
    overlap += Math.min(a.data[i], b.data[i]);
    union += Math.max(a.data[i], b.data[i]);
  }
  return union <= 1e-9 ? 0 : overlap / union;
}

export function mirrorDensity(image: DensityImage): DensityImage {
  const mirrored = new Float32Array(image.data.length);
  for (let y = 0; y < image.size; y++) {
    for (let x = 0; x < image.size; x++) {
      mirrored[y * image.size + x] = image.data[y * image.size + (image.size - 1 - x)];
    }
  }
  return { size: image.size, data: mirrored };
}
