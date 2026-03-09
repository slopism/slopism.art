import fs from "node:fs/promises";
import path from "node:path";
import { decodePng } from "./png.js";
import {
  blurDensity,
  continuousIoU,
  mirrorDensity,
  renderLayoutDensity,
  thresholdDensity,
  type DensityImage,
} from "./raster.js";
import type { LayoutResult, LayoutView } from "./types.js";

export interface LoadedReference {
  path: string;
  image: DensityImage;
  mirrored: DensityImage;
  areaRatio: number;
  aspect: number;
  componentCount: number;
  largestComponentRatio: number;
  holeCount: number;
}

export interface ReferenceScore {
  score: number;
  view: LayoutView;
  matchedReference: string;
  overlap: number;
  renderAspect: number;
  componentCount: number;
  largestComponentRatio: number;
  holeCount: number;
}

type ShapeFeatures = {
  areaRatio: number;
  aspect: number;
  componentCount: number;
  largestComponentRatio: number;
  holeCount: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function fitMaskToSquare(
  source: Uint8Array,
  width: number,
  height: number,
  size: number,
): Float32Array {
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (source[y * width + x] === 0) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }

  if (maxX < minX || maxY < minY) {
    return new Float32Array(size * size);
  }

  const padding = 4;
  minX = Math.max(0, minX - padding);
  minY = Math.max(0, minY - padding);
  maxX = Math.min(width - 1, maxX + padding);
  maxY = Math.min(height - 1, maxY + padding);

  const spanX = Math.max(1, maxX - minX + 1);
  const spanY = Math.max(1, maxY - minY + 1);
  const scale = Math.min((size * 0.78) / spanX, (size * 0.78) / spanY);
  const scaledW = spanX * scale;
  const scaledH = spanY * scale;
  const offsetX = (size - scaledW) / 2;
  const offsetY = (size - scaledH) / 2;
  const out = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sourceX = (x + 0.5 - offsetX) / scale + minX - 0.5;
      const sourceY = (y + 0.5 - offsetY) / scale + minY - 0.5;
      const sx = clamp(Math.round(sourceX), 0, width - 1);
      const sy = clamp(Math.round(sourceY), 0, height - 1);
      out[y * size + x] = source[sy * width + sx];
    }
  }

  return out;
}

function luminance(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function componentStats(mask: Uint8Array, size: number): ShapeFeatures {
  const visited = new Uint8Array(mask.length);
  let onPixels = 0;
  let componentCount = 0;
  let largestComponent = 0;
  let minX = size;
  let maxX = -1;
  let minY = size;
  let maxY = -1;

  const stackX = new Int32Array(mask.length);
  const stackY = new Int32Array(mask.length);

  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === 1) onPixels++;
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const start = y * size + x;
      if (mask[start] === 0 || visited[start] === 1) continue;
      componentCount++;
      let top = 0;
      let area = 0;
      stackX[top] = x;
      stackY[top] = y;
      visited[start] = 1;

      while (top >= 0) {
        const cx = stackX[top];
        const cy = stackY[top];
        top--;
        area++;
        minX = Math.min(minX, cx);
        maxX = Math.max(maxX, cx);
        minY = Math.min(minY, cy);
        maxY = Math.max(maxY, cy);

        const neighbors = [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const next = ny * size + nx;
          if (mask[next] === 0 || visited[next] === 1) continue;
          visited[next] = 1;
          top++;
          stackX[top] = nx;
          stackY[top] = ny;
        }
      }
      largestComponent = Math.max(largestComponent, area);
    }
  }

  const aspect = maxX < minX || maxY < minY ? 1 : (maxX - minX + 1) / Math.max(1, maxY - minY + 1);
  const areaRatio = onPixels / mask.length;
  const largestComponentRatio = onPixels === 0 ? 0 : largestComponent / onPixels;

  const background = new Uint8Array(mask.length);
  let holes = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      if (mask[index] === 1 || background[index] === 1) continue;

      let touchesBorder = false;
      let top = 0;
      let area = 0;
      stackX[top] = x;
      stackY[top] = y;
      background[index] = 1;

      while (top >= 0) {
        const cx = stackX[top];
        const cy = stackY[top];
        top--;
        area++;
        if (cx === 0 || cy === 0 || cx === size - 1 || cy === size - 1) {
          touchesBorder = true;
        }
        const neighbors = [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const next = ny * size + nx;
          if (mask[next] === 1 || background[next] === 1) continue;
          background[next] = 1;
          top++;
          stackX[top] = nx;
          stackY[top] = ny;
        }
      }

      if (!touchesBorder && area >= 8) {
        holes++;
      }
    }
  }

  return {
    areaRatio,
    aspect,
    componentCount,
    largestComponentRatio,
    holeCount: holes,
  };
}

function preprocessReferenceMask(rgba: Uint8Array, width: number, height: number, size: number): DensityImage {
  const rawMask = new Uint8Array(width * height);
  for (let i = 0, out = 0; i < rgba.length; i += 4, out++) {
    const alpha = rgba[i + 3] / 255;
    const light = luminance(rgba[i], rgba[i + 1], rgba[i + 2]) * alpha;
    rawMask[out] = light >= 0.06 ? 1 : 0;
  }

  const fitted = fitMaskToSquare(rawMask, width, height, size);
  return blurDensity({ size, data: fitted }, 2);
}

export async function loadReferenceImages(paths: string[], size = 160): Promise<LoadedReference[]> {
  const refs: LoadedReference[] = [];
  for (const refPath of paths) {
    const buffer = await fs.readFile(refPath);
    const png = decodePng(buffer);
    const image = preprocessReferenceMask(png.data, png.width, png.height, size);
    const mask = thresholdDensity(image, 0.18);
    const stats = componentStats(mask, image.size);
    refs.push({
      path: path.resolve(refPath),
      image,
      mirrored: mirrorDensity(image),
      areaRatio: stats.areaRatio,
      aspect: stats.aspect,
      componentCount: stats.componentCount,
      largestComponentRatio: stats.largestComponentRatio,
      holeCount: stats.holeCount,
    });
  }
  return refs;
}

function buildViewGrid(): LayoutView[] {
  const views: LayoutView[] = [];
  const pitches = [0.12, 0.26, 0.4, 0.54];
  for (let yawStep = 0; yawStep < 12; yawStep++) {
    for (const pitch of pitches) {
      views.push({
        yaw: (yawStep / 12) * Math.PI * 2,
        pitch,
      });
    }
  }
  return views;
}

export function scoreResultAgainstReferences(
  result: LayoutResult,
  references: LoadedReference[],
): ReferenceScore {
  const views = buildViewGrid();
  const activeEdgeFraction = result.edges.length === 0 ? 0 : result.activeEdgeIds.length / result.edges.length;
  let best: ReferenceScore | null = null;

  for (const view of views) {
    const density = blurDensity(renderLayoutDensity(result, view, references[0]?.image.size ?? 160), 2);
    const mirrored = mirrorDensity(density);
    const mask = thresholdDensity(density, 0.14);
    const stats = componentStats(mask, density.size);

    for (const reference of references) {
      const overlap = Math.max(
        continuousIoU(density, reference.image),
        continuousIoU(mirrored, reference.image),
        continuousIoU(density, reference.mirrored),
      );
      const targetAspect = Math.max(reference.aspect, 1.3);
      const aspectPenalty = Math.abs(Math.log(Math.max(1e-4, stats.aspect) / Math.max(1e-4, targetAspect)));
      const areaPenalty = Math.abs(stats.areaRatio - reference.areaRatio);
      const componentPenalty = Math.max(0, stats.componentCount - 3) * 0.52;
      const holePenalty = Math.max(0, stats.holeCount - 3) * 0.24;
      const activeEdgePenalty = Math.max(0, activeEdgeFraction - 0.18) * 5.5;
      const fragmentPenalty = Math.max(0, 0.96 - stats.largestComponentRatio) * 10;
      const activeEdgeReward = activeEdgeFraction >= 0.015 && activeEdgeFraction <= 0.12 ? 0.45 : 0;
      const elongationReward = Math.max(0, Math.min(1.15, (stats.aspect - 1.18) * 3.1));
      const cohesionReward = stats.largestComponentRatio * 1.1;
      const score = overlap * 9
        + cohesionReward
        + activeEdgeReward
        + elongationReward
        - aspectPenalty * 2.1
        - areaPenalty * 3
        - componentPenalty
        - holePenalty
        - activeEdgePenalty
        - fragmentPenalty;

      if (!best || score > best.score) {
        best = {
          score,
          view,
          matchedReference: reference.path,
          overlap,
          renderAspect: stats.aspect,
          componentCount: stats.componentCount,
          largestComponentRatio: stats.largestComponentRatio,
          holeCount: stats.holeCount,
        };
      }
    }
  }

  if (!best) {
    throw new Error("No reference score candidates generated");
  }

  return best;
}
