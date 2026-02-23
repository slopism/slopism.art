import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { allocateIntegerWidths, pushVoxel } from "../SlopistV25View/sceneCore";
import type { Point3, VoxVoxel } from "../SlopistV25View/sceneCore";
import type { V32Voice } from "./types";

export const STAGE_LEVEL = {
  research: 150,
  drafts: 132,
  modelFinals: 114,
  converted: 96,
  blind: 78,
  synthesis: 60,
  candidates: 42,
  winners: 28,
  final: 14,
} as const;

type ClusterStage = "research" | "drafts" | "modelFinals" | "converted" | "blind" | "synthesis";

const MODEL_LAYOUT_POINTS = [
  { x: -18, y: -12 },
  { x: 18, y: -12 },
  { x: -18, y: 12 },
  { x: 18, y: 12 },
  { x: 0, y: 0 },
] as const;

const STAGE_LAYOUT_WARP: Record<ClusterStage, { x: number; y: number }> = {
  research: { x: 0, y: 0 },
  drafts: { x: -2, y: 2 },
  modelFinals: { x: 2, y: -2 },
  converted: { x: -2, y: 2 },
  blind: { x: 2, y: -2 },
  synthesis: { x: -1, y: 1 },
};

const STAGE_CLUSTERS: Record<
  ClusterStage,
  {
    centerX: number;
    centerY: number;
    radiusX: number;
    radiusY: number;
    ringColor: string;
  }
> = {
  research: { centerX: 30, centerY: STAGE_LEVEL.research, radiusX: 24, radiusY: 13, ringColor: "#101322" },
  drafts: { centerX: 28, centerY: STAGE_LEVEL.drafts, radiusX: 24, radiusY: 13, ringColor: "#12162A" },
  modelFinals: {
    centerX: 32,
    centerY: STAGE_LEVEL.modelFinals,
    radiusX: 23,
    radiusY: 12,
    ringColor: "#13192F",
  },
  converted: {
    centerX: 27,
    centerY: STAGE_LEVEL.converted,
    radiusX: 22,
    radiusY: 11,
    ringColor: "#151B31",
  },
  blind: { centerX: 31, centerY: STAGE_LEVEL.blind, radiusX: 21, radiusY: 11, ringColor: "#171D33" },
  synthesis: {
    centerX: 29,
    centerY: STAGE_LEVEL.synthesis,
    radiusX: 19,
    radiusY: 10,
    ringColor: "#182036",
  },
};

export const DRAFT_BRANCH_OFFSETS = [
  { x: -5, y: -2 },
  { x: 1, y: 4 },
  { x: 5, y: -1 },
] as const;

export const CANDIDATE_Z_STACK = [1, 4, 7, 10, 13] as const;
export const PANEL_Z_BASE = 6;
export const SECTION_START_X = 8;
export const SECTION_GAP = 2;
const FINAL_WIDTH_TOTAL = 74;

export type SectionLayout = {
  key: string;
  startX: number;
  width: number;
  endX: number;
};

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

function hash(seed: number, x: number, z: number) {
  return (seed * 1103515245 + x * 173 + z * 97 + 12345) >>> 0;
}

function mixedColor(voices: string[], voiceMap: Record<string, V32Voice>, seed: number, x: number, z: number) {
  if (voices.length <= 0) return "#8A8678";
  if (voices.length === 1) return voiceMap[voices[0]]?.palette.distilled ?? "#8A8678";
  const selected = voices[hash(seed, x, z) % voices.length];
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

export function panelCenter(x: number, y: number, z: number, width: number, height: number): Point3 {
  return {
    x: x + Math.floor(width / 2),
    y,
    z: z + Math.floor(height / 2),
  };
}

export function stageCenter(stage: ClusterStage) {
  const cluster = STAGE_CLUSTERS[stage];
  return {
    x: cluster.centerX,
    y: cluster.centerY,
    z: PANEL_Z_BASE + 2,
  };
}

export function clusterAnchor(modelIndex: number, stage: ClusterStage) {
  const cluster = STAGE_CLUSTERS[stage];
  const point = MODEL_LAYOUT_POINTS[modelIndex % MODEL_LAYOUT_POINTS.length] ?? MODEL_LAYOUT_POINTS[0];
  const warp = STAGE_LAYOUT_WARP[stage];

  return {
    x: cluster.centerX + point.x + warp.x,
    y: cluster.centerY + point.y + warp.y,
  };
}

export function pushStageRing(voxels: VoxVoxel[], stage: ClusterStage) {
  const cluster = STAGE_CLUSTERS[stage];

  for (let angle = 0; angle < 360; angle += 15) {
    const theta = (angle * Math.PI) / 180;
    const x = cluster.centerX + Math.round(Math.cos(theta) * cluster.radiusX);
    const y = cluster.centerY + Math.round(Math.sin(theta) * cluster.radiusY);
    pushVoxel(voxels, x, y, 2, cluster.ringColor);
  }

  pushVoxel(voxels, cluster.centerX, cluster.centerY, 3, "#1E263F");
  pushVoxel(voxels, cluster.centerX + 1, cluster.centerY, 3, "#1E263F");
  pushVoxel(voxels, cluster.centerX - 1, cluster.centerY, 3, "#1E263F");
}

export function pushLatticePanel(voxels: VoxVoxel[], voiceMap: Record<string, V32Voice>, spec: PanelSpec) {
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

export function pushThread(
  voxels: VoxVoxel[],
  from: Point3,
  to: Point3,
  color: string,
  lift: number,
  sway: number,
  beadEvery = 5,
) {
  const steps = Math.max(16, Math.abs(to.x - from.x) + Math.abs(to.y - from.y) + Math.abs(to.z - from.z));

  for (let step = 0; step <= steps; step += 1) {
    if (step % 2 !== 0 && step !== steps) continue;

    const t = step / steps;
    const arc = Math.sin(Math.PI * t) * lift;
    const wobble = Math.sin(t * Math.PI * 2 + (from.x + to.y) * 0.11) * sway;
    const x = Math.round(from.x + (to.x - from.x) * t + wobble);
    const y = Math.round(from.y + (to.y - from.y) * t);
    const z = Math.max(1, Math.round(from.z + (to.z - from.z) * t + arc));

    pushVoxel(voxels, x, y, z, color);

    if (step % beadEvery === 0 && step !== 0 && step !== steps) {
      pushVoxel(voxels, x, y, z + 1, color);
      if (step % (beadEvery * 2) === 0) {
        pushVoxel(voxels, x + 1, y, z, color);
      }
    }
  }
}

export function pushBurrowChamber(
  voxels: VoxVoxel[],
  center: Point3,
  color: string,
  seed: number,
  radius = 4,
) {
  for (let dx = -radius; dx <= radius; dx += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      const dist2 = dx * dx + dy * dy;
      if (dist2 > radius * radius || dist2 < Math.max(2, Math.floor(radius * radius * 0.38))) continue;
      if (((dx * 17 + dy * 13 + seed) & 1) === 1) continue;

      const z = Math.max(2, center.z - 3 + ((dx * dx + dy * dy + seed) % 2));
      pushVoxel(voxels, center.x + dx, center.y + dy, z, color);
    }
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
