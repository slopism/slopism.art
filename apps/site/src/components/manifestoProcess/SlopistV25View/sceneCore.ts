import type { VoxSceneProps } from "@layoutit/voxcss/react";

export type VoxVoxel = NonNullable<VoxSceneProps["voxels"]>[number];

export type DraftPalette = {
  draft: [string, string, string];
  distilled: string;
  accent: string;
  noise: string;
  icon: string;
};

export type Point3 = {
  x: number;
  y: number;
  z: number;
};

export const LANE_START_X = 8;
export const LANE_STEP_X = 14;
export const RESEARCH_Y = 82;
export const DRAFT_Y = [50, 60, 70] as const;
export const DISTILLED_Y = 36;
export const HUB_Y = 22;
export const FINAL_X = 14;
export const FINAL_Y = 8;
export const FINAL_Z_BASE = 7;
export const FINAL_COLS = 24;
export const FINAL_ROWS = 15;

export const HUB_OFFSETS = [
  [-2, -1],
  [0, -1],
  [2, -1],
  [-1, 1],
  [1, 1],
] as const;

export const SOURCE_MARKERS = [
  [-2, -1],
  [2, -1],
  [-2, 1],
  [2, 1],
] as const;

const MODEL_PALETTES: Record<string, DraftPalette> = {
  claude: {
    draft: ["#C25C43", "#D67253", "#EA8866"],
    distilled: "#F09877",
    accent: "#FFD8C9",
    noise: "#6B3527",
    icon: "/icons/models/claude.svg",
  },
  gpt: {
    draft: ["#8D8D8B", "#BBBAB4", "#E7E4DB"],
    distilled: "#F6F2E9",
    accent: "#FFFFFF",
    noise: "#545557",
    icon: "/icons/models/gpt.svg",
  },
  grok: {
    draft: ["#3D4CAA", "#5866C6", "#7482DF"],
    distilled: "#8A95F2",
    accent: "#C9D0FF",
    noise: "#20274F",
    icon: "/icons/models/grok.svg",
  },
  deepseek: {
    draft: ["#2D51CB", "#3B66E2", "#4B7CF9"],
    distilled: "#6E95FF",
    accent: "#AFC4FF",
    noise: "#19357E",
    icon: "/icons/models/deepseek.svg",
  },
  gemini: {
    draft: ["#2F88D1", "#3FA3E8", "#62BFF9"],
    distilled: "#80D5FF",
    accent: "#B8F0FF",
    noise: "#1D5076",
    icon: "/icons/models/gemini.svg",
  },
};

export function normalizeModel(model: string) {
  return model.toLowerCase();
}

export function resolvePalette(model: string): DraftPalette {
  return (
    MODEL_PALETTES[normalizeModel(model)] ?? {
      draft: ["#5A5650", "#8A8678", "#B6B2A7"],
      distilled: "#D4A82A",
      accent: "#F2E2A2",
      noise: "#3D392F",
      icon: "/icons/models/gpt.svg",
    }
  );
}

export function pushVoxel(
  voxels: VoxVoxel[],
  x: number,
  y: number,
  z: number,
  color: string,
  shape?: "ramp" | "wedge" | "spike",
  rot?: number,
  texture?: string,
) {
  voxels.push({ x, y, z, color, shape, rot, texture });
}

export function wordsToGrid(words: number): { cols: number; rows: number } {
  const cells = Math.max(12, Math.min(24, Math.round(words / 34)));
  const cols = Math.max(4, Math.min(8, Math.round(Math.sqrt(cells * 1.35))));
  const rows = Math.max(3, Math.ceil(cells / cols));
  return { cols, rows };
}

export function researchHeight(words: number) {
  return Math.max(3, Math.min(8, Math.round(words / 270)));
}

export function plateCenter(originX: number, originY: number, cols: number, rows: number, z: number): Point3 {
  return {
    x: originX + Math.floor(cols / 2),
    y: originY + Math.floor(rows / 2),
    z,
  };
}

export function pushPlate(
  voxels: VoxVoxel[],
  originX: number,
  originY: number,
  z: number,
  cols: number,
  rows: number,
  baseColor: string,
  accentColor: string,
  noiseColor: string,
  seed: number,
) {
  for (let dx = 0; dx < cols; dx += 1) {
    for (let dy = 0; dy < rows; dy += 1) {
      const noise = (dx * 19 + dy * 13 + seed) % 31;
      const color = noise === 0 ? noiseColor : baseColor;
      pushVoxel(voxels, originX + dx, originY + dy, z, color);
      if (noise === 6 || noise === 15) {
        pushVoxel(voxels, originX + dx, originY + dy, z + 1, accentColor);
      }
    }
  }
}

export function pushBridge(voxels: VoxVoxel[], from: Point3, to: Point3, color: string, arcHeight: number) {
  const steps = Math.max(8, Math.abs(to.x - from.x) + Math.abs(to.y - from.y));
  for (let step = 0; step <= steps; step += 1) {
    if (step % 2 !== 0 && step !== steps) continue;

    const t = step / steps;
    const arc = Math.sin(Math.PI * t) * arcHeight;
    const x = Math.round(from.x + (to.x - from.x) * t);
    const y = Math.round(from.y + (to.y - from.y) * t);
    const z = Math.max(1, Math.round(from.z + (to.z - from.z) * t + arc));

    pushVoxel(voxels, x, y, z, color);
    if (step % 8 === 0) pushVoxel(voxels, x, y, z + 1, color);
  }
}

export function allocateIntegerWidths(total: number, weights: number[]) {
  const safeWeights = weights.map((weight) => Math.max(0.0001, weight));
  const sum = safeWeights.reduce((acc, value) => acc + value, 0) || 1;
  const base = safeWeights.map((weight) => Math.floor((weight / sum) * total));
  const remainders = safeWeights.map((weight, index) => ({
    index,
    frac: (weight / sum) * total - base[index],
  }));

  let used = base.reduce((acc, value) => acc + value, 0);
  remainders.sort((a, b) => b.frac - a.frac);

  let cursor = 0;
  while (used < total) {
    const target = remainders[cursor % remainders.length];
    base[target.index] += 1;
    used += 1;
    cursor += 1;
  }

  return base;
}
