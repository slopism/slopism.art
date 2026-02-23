import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { allocateIntegerWidths, pushVoxel } from "../SlopistV25View/sceneCore";
import type { Point3, VoxVoxel } from "../SlopistV25View/sceneCore";
import type { V29Voice } from "./types";

export const STAGE_Y = {
  research: 132,
  drafts: 116,
  modelFinals: 100,
  converted: 86,
  blind: 72,
  synthesis: 58,
  candidates: 42,
  winners: 28,
  final: 14,
} as const;

export const VOICE_START_X = 8;
export const VOICE_STEP_X = 14;
export const VOICE_FORMATION = [
  { laneX: 10, laneYOffset: 6 },
  { laneX: 40, laneYOffset: 6 },
  { laneX: 25, laneYOffset: 0 },
  { laneX: 18, laneYOffset: -6 },
  { laneX: 32, laneYOffset: -6 },
] as const;
export const SECTION_START_X = 6;
export const SECTION_GAP = 2;
export const FINAL_WIDTH_TOTAL = 74;
export const PANEL_Z_BASE = 6;
export const DRAFT_OFFSETS = [-4, 0, 4] as const;
export const CANDIDATE_Z_STACK = [1, 4, 7, 10, 13] as const;

export type SectionLayout = {
  key: string;
  startX: number;
  width: number;
  endX: number;
};

export function words(text: string) {
  return text.split(/\s+/).filter(Boolean).length;
}

export function scale(value: number, minIn: number, maxIn: number, minOut: number, maxOut: number) {
  const clamped = Math.min(maxIn, Math.max(minIn, value));
  if (maxIn <= minIn) return minOut;
  const ratio = (clamped - minIn) / (maxIn - minIn);
  return Math.round(minOut + ratio * (maxOut - minOut));
}

function hash(seed: number, x: number, z: number) {
  return (seed * 1103515245 + x * 173 + z * 97 + 12345) >>> 0;
}

export function panelCenter(x: number, y: number, z: number, width: number, height: number): Point3 {
  return {
    x: x + Math.floor(width / 2),
    y,
    z: z + Math.floor(height / 2),
  };
}

function mixedColor(voices: string[], voiceMap: Record<string, V29Voice>, seed: number, x: number, z: number) {
  if (voices.length <= 0) return "#8A8678";
  if (voices.length === 1) {
    return voiceMap[voices[0]]?.palette.distilled ?? "#8A8678";
  }
  const selected = voices[hash(seed, x, z) % voices.length];
  return voiceMap[selected]?.palette.distilled ?? "#8A8678";
}

type PanelSpec = {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  sourceVoices: string[];
  seed: number;
  frameColor?: string;
};

export function pushLatticePanel(voxels: VoxVoxel[], voiceMap: Record<string, V29Voice>, spec: PanelSpec) {
  const { x, y, z, width, height, sourceVoices, seed, frameColor } = spec;
  const frame = frameColor ?? "#1A1D2B";

  for (let dx = 0; dx < width; dx += 1) {
    for (let dz = 0; dz < height; dz += 1) {
      const color = mixedColor(sourceVoices, voiceMap, seed, dx, dz);
      pushVoxel(voxels, x + dx, y, z + dz, color);

      if ((dx === 0 || dx === width - 1 || dz === 0 || dz === height - 1) && (dx + dz + seed) % 2 === 0) {
        pushVoxel(voxels, x + dx, y + 1, z + dz, frame);
      }
    }
  }
}

export function pushFlow(voxels: VoxVoxel[], from: Point3, to: Point3, color: string, arc: number) {
  const steps = Math.max(10, Math.abs(to.x - from.x) + Math.abs(to.y - from.y));
  for (let step = 0; step <= steps; step += 1) {
    if (step % 2 !== 0 && step !== steps) continue;

    const t = step / steps;
    const x = Math.round(from.x + (to.x - from.x) * t);
    const y = Math.round(from.y + (to.y - from.y) * t);
    const z = Math.max(1, Math.round(from.z + (to.z - from.z) * t + Math.sin(Math.PI * t) * arc));
    pushVoxel(voxels, x, y, z, color);
  }
}

export function buildSectionLayout(data: ManifestoProcessData): SectionLayout[] {
  const sectionCount = data.sectionOrder.length;
  const widthBudget = Math.max(24, FINAL_WIDTH_TOTAL - SECTION_GAP * Math.max(0, sectionCount - 1));
  const sectionWeights = data.sectionOrder.map((sectionKey) => words(data.sections[sectionKey].finalText));
  const sectionWidths = allocateIntegerWidths(widthBudget, sectionWeights).map((value) => Math.max(4, value));

  const layout: SectionLayout[] = [];
  let cursorX = SECTION_START_X;
  data.sectionOrder.forEach((sectionKey, index) => {
    const width = sectionWidths[index] ?? 4;
    layout.push({ key: sectionKey, startX: cursorX, width, endX: cursorX + width - 1 });
    cursorX += width + SECTION_GAP;
  });

  return layout;
}
