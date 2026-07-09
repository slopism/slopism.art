import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { allocateIntegerWidths, pushVoxel } from "../SlopistV25View/sceneCore";
import type { Point3, VoxVoxel } from "../SlopistV25View/sceneCore";
import type { V33Voice } from "./types";

export const STAGE_T = {
  research: 26,
  drafts: 42,
  modelFinals: 58,
  converted: 74,
  blind: 90,
  synthesis: 106,
  candidates: 122,
  winners: 138,
  final: 154,
} as const;

export type StageKey = keyof typeof STAGE_T;

const PLANE_CENTER = {
  x: 56,
  y: 78,
} as const;

const MODEL_UV = [
  { x: -22, y: -18 },
  { x: 22, y: -18 },
  { x: -22, y: 18 },
  { x: 22, y: 18 },
  { x: 0, y: 0 },
] as const;

const STAGE_DRIFT: Record<StageKey, { x: number; y: number }> = {
  research: { x: -2, y: 2 },
  drafts: { x: 2, y: -2 },
  modelFinals: { x: -1, y: 1 },
  converted: { x: 1, y: -1 },
  blind: { x: -2, y: 2 },
  synthesis: { x: 2, y: -2 },
  candidates: { x: 0, y: 0 },
  winners: { x: 0, y: 0 },
  final: { x: 0, y: 0 },
};

const STAGE_RING_COLORS: Record<StageKey, string> = {
  research: "#101322",
  drafts: "#12162A",
  modelFinals: "#151A2D",
  converted: "#171D31",
  blind: "#1A2036",
  synthesis: "#1C233A",
  candidates: "#1E263F",
  winners: "#202A43",
  final: "#232F48",
};

const SECTION_GRID = {
  xStart: 30,
  xStep: 18,
  yTop: 98,
  yBottom: 58,
} as const;

export const DRAFT_TRIAD_OFFSETS = [
  { x: -6, y: 5 },
  { x: 6, y: 5 },
  { x: 0, y: -5 },
] as const;

export const CANDIDATE_FAN_OFFSETS = [
  { x: -7, y: 6 },
  { x: 7, y: 6 },
  { x: -7, y: -6 },
  { x: 7, y: -6 },
  { x: 0, y: 0 },
] as const;

export type SectionLayout = {
  key: string;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
};

type PlateSpec = {
  centerX: number;
  centerY: number;
  t: number;
  width: number;
  height: number;
  sourceVoices: string[];
  seed: number;
  frameColor?: string;
};

function hash(seed: number, a: number, b: number) {
  return (seed * 1103515245 + a * 173 + b * 97 + 12345) >>> 0;
}

function mixedColor(
  voices: string[],
  voiceMap: Record<string, V33Voice>,
  seed: number,
  u: number,
  v: number,
) {
  if (voices.length <= 0) return "#8A8678";
  if (voices.length === 1) return voiceMap[voices[0]]?.palette.distilled ?? "#8A8678";
  const selected = voices[hash(seed, u, v) % voices.length];
  return voiceMap[selected]?.palette.distilled ?? "#8A8678";
}

export function words(text: string) {
  return text.split(/\s+/).filter(Boolean).length;
}

export function scale(value: number, minIn: number, maxIn: number, minOut: number, maxOut: number) {
  const clamped = Math.min(maxIn, Math.max(minIn, value));
  if (maxIn <= minIn) return minOut;
  const ratio = (clamped - minIn) / (maxIn - minIn);
  return Math.round(minOut + ratio * (maxOut - minOut));
}

export function modelAnchor(modelIndex: number, stage: StageKey): { x: number; y: number; t: number } {
  const point = MODEL_UV[modelIndex % MODEL_UV.length] ?? MODEL_UV[0];
  const drift = STAGE_DRIFT[stage];

  return {
    x: PLANE_CENTER.x + point.x + drift.x,
    y: PLANE_CENTER.y + point.y + drift.y,
    t: STAGE_T[stage],
  };
}

export function plateCenter(centerX: number, centerY: number, t: number): Point3 {
  return {
    x: centerX,
    y: centerY,
    z: t,
  };
}

export function pushPlateUV(voxels: VoxVoxel[], voiceMap: Record<string, V33Voice>, spec: PlateSpec) {
  const { centerX, centerY, t, width, height, sourceVoices, seed, frameColor } = spec;
  const halfW = Math.floor(width / 2);
  const halfH = Math.floor(height / 2);
  const frame = frameColor ?? "#1A1D2B";

  for (let du = -halfW; du <= halfW; du += 1) {
    for (let dv = -halfH; dv <= halfH; dv += 1) {
      const x = centerX + du;
      const y = centerY + dv;
      const edge = Math.abs(du) === halfW || Math.abs(dv) === halfH;
      const color = mixedColor(sourceVoices, voiceMap, seed, du, dv);

      pushVoxel(voxels, x, y, t, color);

      if (edge && ((du + dv + seed) & 1) === 0) {
        pushVoxel(voxels, x, y, t + 1, frame);
      }
    }
  }
}

export function pushTunnel(
  voxels: VoxVoxel[],
  from: Point3,
  to: Point3,
  color: string,
  lateral = 1.1,
  lift = 2,
) {
  const steps = Math.max(18, Math.abs(to.x - from.x) + Math.abs(to.y - from.y) + Math.abs(to.z - from.z));

  for (let step = 0; step <= steps; step += 1) {
    if (step % 2 !== 0 && step !== steps) continue;

    const t = step / steps;
    const x = Math.round(from.x + (to.x - from.x) * t + Math.sin(t * Math.PI * 2) * lateral);
    const y = Math.round(from.y + (to.y - from.y) * t + Math.cos(t * Math.PI * 2) * lateral * 0.4);
    const z = Math.round(from.z + (to.z - from.z) * t + Math.sin(Math.PI * t) * lift);

    pushVoxel(voxels, x, y, z, color);

    if (step % 6 === 0 && step !== 0 && step !== steps) {
      pushVoxel(voxels, x + 1, y, z, color);
    }
  }
}

export function pushStageCut(voxels: VoxVoxel[], stage: StageKey) {
  const t = STAGE_T[stage];
  const color = STAGE_RING_COLORS[stage];
  const radiusU = 34;
  const radiusV = 26;

  for (let deg = 0; deg < 360; deg += 12) {
    const theta = (deg * Math.PI) / 180;
    const x = PLANE_CENTER.x + Math.round(Math.cos(theta) * radiusU);
    const y = PLANE_CENTER.y + Math.round(Math.sin(theta) * radiusV);
    pushVoxel(voxels, x, y, t, color);
  }

  pushVoxel(voxels, PLANE_CENTER.x, PLANE_CENTER.y, t, color);
}

export function buildSectionLayout(data: ManifestoProcessData): SectionLayout[] {
  const weights = data.sectionOrder.map((sectionKey) => words(data.sections[sectionKey].finalText));
  const widthBudget = 70;
  const widths = allocateIntegerWidths(widthBudget, weights).map((value) => Math.max(5, Math.min(13, value)));

  return data.sectionOrder.map((sectionKey, index) => {
    const row = Math.floor(index / 4);
    const col = index % 4;

    return {
      key: sectionKey,
      width: widths[index] ?? 8,
      height: scale(weights[index] ?? 120, 60, 260, 5, 9),
      centerX: SECTION_GRID.xStart + col * SECTION_GRID.xStep,
      centerY: row === 0 ? SECTION_GRID.yTop : SECTION_GRID.yBottom,
    };
  });
}
