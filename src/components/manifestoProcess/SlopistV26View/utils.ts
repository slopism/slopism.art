import type { ManifestoProcessData } from "@/lib/manifesto-process";
import {
  allocateIntegerWidths,
  normalizeModel,
  pushVoxel,
  resolvePalette,
} from "../SlopistV25View/sceneCore";
import type { DraftPalette, Point3, VoxVoxel } from "../SlopistV25View/sceneCore";

const LANE_START_X = 8;
const LANE_STEP_X = 12;
const RESEARCH_Y = 86;
const DRAFT_Y_BY_VERSION = [66, 58, 50] as const;
const DISTILLED_Y = 40;
const FILTER_Y = 28;
const FINAL_Y = 14;
const FINAL_Z_BASE = 6;
const FINAL_HEIGHT = 14;
const FINAL_WIDTH_BUDGET = 56;
const SECTION_GAP = 1;

type V26Voice = {
  voice: string;
  model: string;
  laneX: number;
  palette: DraftPalette;
};

export type V26SceneOptions = {
  showPipeline: boolean;
  showFlows: boolean;
  showDeadPaths: boolean;
};

export type V26Scene = {
  voxels: VoxVoxel[];
  rows: number;
  cols: number;
  depth: number;
  contributionByVoice: Record<string, number>;
};

function wordCount(text: string) {
  return text.split(/\s+/).filter(Boolean).length;
}

function scaleToRange(value: number, inMin: number, inMax: number, outMin: number, outMax: number) {
  const clamped = Math.min(inMax, Math.max(inMin, value));
  if (inMax <= inMin) return outMin;
  const ratio = (clamped - inMin) / (inMax - inMin);
  return Math.round(outMin + ratio * (outMax - outMin));
}

function pushBlock(
  voxels: VoxVoxel[],
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  height: number,
  color: string,
) {
  for (let dx = 0; dx < width; dx += 1) {
    for (let dy = 0; dy < depth; dy += 1) {
      for (let dz = 0; dz < height; dz += 1) {
        pushVoxel(voxels, x + dx, y + dy, z + dz, color);
      }
    }
  }
}

function blockCenter(
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  height: number,
): Point3 {
  return {
    x: x + Math.floor(width / 2),
    y: y + Math.floor(depth / 2),
    z: z + Math.floor(height / 2),
  };
}

function pushBridge(voxels: VoxVoxel[], from: Point3, to: Point3, color: string, arcHeight: number) {
  const steps = Math.max(10, Math.abs(to.x - from.x) + Math.abs(to.y - from.y));
  for (let step = 0; step <= steps; step += 1) {
    if (step % 2 !== 0 && step !== steps) continue;

    const t = step / steps;
    const arc = Math.sin(Math.PI * t) * arcHeight;
    const x = Math.round(from.x + (to.x - from.x) * t);
    const y = Math.round(from.y + (to.y - from.y) * t);
    const z = Math.max(1, Math.round(from.z + (to.z - from.z) * t + arc));

    pushVoxel(voxels, x, y, z, color);
  }
}

export function buildV26Voices(data: ManifestoProcessData): V26Voice[] {
  return data.phases.drafts.perModel.map((entry, index) => {
    const voice = data.voices.find((item) => normalizeModel(item.model) === normalizeModel(entry.model));
    return {
      voice: voice?.id ?? entry.modelId,
      model: entry.model,
      laneX: LANE_START_X + index * LANE_STEP_X,
      palette: resolvePalette(entry.model),
    };
  });
}

export function buildV26Scene(
  data: ManifestoProcessData,
  voices: V26Voice[],
  options: V26SceneOptions,
): V26Scene {
  const voxels: VoxVoxel[] = [];
  const contributionByVoice: Record<string, number> = {};

  const distillCenters: Record<string, Point3> = {};
  const filterCenters: Record<string, Point3> = {};

  const showPipeline = options.showPipeline;

  if (showPipeline) {
    data.phases.drafts.perModel.forEach((modelEntry, modelIndex) => {
      const voice = voices[modelIndex];
      const researchAnalysis = data.phases.research.analyses.find(
        (entry) => normalizeModel(entry.model) === normalizeModel(modelEntry.model),
      );
      const researchHeight = scaleToRange(researchAnalysis?.words ?? 1200, 800, 2600, 4, 10);
      const researchX = voice.laneX + 1;

      pushBlock(voxels, researchX, RESEARCH_Y, 1, 3, 3, researchHeight, voice.palette.draft[0]);
      pushVoxel(
        voxels,
        researchX + 1,
        RESEARCH_Y + 1,
        1 + researchHeight,
        voice.palette.accent,
        undefined,
        undefined,
        voice.palette.icon,
      );
      const researchCenter = blockCenter(researchX, RESEARCH_Y, 1, 3, 3, researchHeight);

      const draftCenters: Point3[] = [];

      modelEntry.drafts.forEach((draft, draftIndex) => {
        const draftHeight = scaleToRange(draft.words, 520, 920, 3, 8);
        const draftY = DRAFT_Y_BY_VERSION[draftIndex];
        const draftX = voice.laneX;

        pushBlock(voxels, draftX, draftY, 2, 6, 4, draftHeight, voice.palette.draft[draftIndex]);
        const draftCenter = blockCenter(draftX, draftY, 2, 6, 4, draftHeight);
        draftCenters.push(draftCenter);

        if (options.showFlows) {
          pushBridge(voxels, researchCenter, draftCenter, voice.palette.draft[draftIndex], 2);
        }
      });

      const distillHeight = scaleToRange(modelEntry.final.words, 620, 950, 5, 9);
      const distillX = voice.laneX + 1;
      pushBlock(voxels, distillX, DISTILLED_Y, 3, 5, 4, distillHeight, voice.palette.distilled);
      const distillCenter = blockCenter(distillX, DISTILLED_Y, 3, 5, 4, distillHeight);
      distillCenters[voice.voice] = distillCenter;
      pushVoxel(voxels, distillCenter.x, distillCenter.y, distillCenter.z + 1, voice.palette.accent);

      if (options.showFlows) {
        draftCenters.forEach((draftCenter) => {
          pushBridge(voxels, draftCenter, distillCenter, voice.palette.distilled, 3);
        });
      }
    });

    data.sectionOrder.forEach((sectionKey, sectionIndex) => {
      const section = data.sections[sectionKey];
      const filterX = 6 + sectionIndex * 7;
      const filterHeight = scaleToRange(wordCount(section.finalText), 60, 260, 4, 10);
      const filterColor = sectionIndex % 2 === 0 ? "#202337" : "#1A1D2D";

      pushBlock(voxels, filterX, FILTER_Y, 3, 5, 3, filterHeight, filterColor);
      const filterCenter = blockCenter(filterX, FILTER_Y, 3, 5, 3, filterHeight);
      filterCenters[sectionKey] = filterCenter;

      section.sourceVoices.forEach((source, sourceIndex) => {
        const palette = voices.find((voice) => voice.voice === source.voice)?.palette;
        if (!palette) return;
        pushVoxel(
          voxels,
          filterX + (sourceIndex % 5),
          FILTER_Y + 1,
          3 + filterHeight,
          palette.distilled,
        );

        if (options.showFlows) {
          const from = distillCenters[source.voice];
          if (from) {
            pushBridge(voxels, from, filterCenter, palette.distilled, 3);
          }
        }
      });
    });
  }

  const sectionWeights = data.sectionOrder.map((sectionKey) => wordCount(data.sections[sectionKey].finalText));
  const sectionWidths = allocateIntegerWidths(FINAL_WIDTH_BUDGET, sectionWeights).map((value) => Math.max(3, value));
  let cursorX = 4;
  let finalCellCount = 0;

  data.sectionOrder.forEach((sectionKey, sectionIndex) => {
    const section = data.sections[sectionKey];
    const width = sectionWidths[sectionIndex] ?? 3;
    const startX = cursorX;
    const endX = startX + width - 1;
    const winnerVoice = section.selectedSynthesis?.voice;
    const winnerPalette = winnerVoice
      ? voices.find((voice) => voice.voice === winnerVoice)?.palette
      : undefined;
    const frameColor = winnerPalette?.accent ?? "#D4A82A";

    for (let dx = 0; dx < width; dx += 1) {
      for (let dz = 0; dz < FINAL_HEIGHT; dz += 1) {
        const source = section.sourceVoices[(dx * 7 + dz * 5 + sectionIndex * 2) % section.sourceVoices.length];
        const palette = voices.find((voice) => voice.voice === source.voice)?.palette;
        const color = palette?.distilled ?? "#8A8678";

        pushVoxel(voxels, startX + dx, FINAL_Y, FINAL_Z_BASE + dz, color);
        if ((dx + dz + sectionIndex) % 8 === 0) {
          pushVoxel(voxels, startX + dx, FINAL_Y + 1, FINAL_Z_BASE + dz, frameColor);
        }

        if (source?.voice) {
          contributionByVoice[source.voice] = (contributionByVoice[source.voice] ?? 0) + 1;
        }
        finalCellCount += 1;
      }
    }

    for (let dz = 0; dz < FINAL_HEIGHT; dz += 1) {
      pushVoxel(voxels, startX, FINAL_Y + 1, FINAL_Z_BASE + dz, frameColor);
      pushVoxel(voxels, endX, FINAL_Y + 1, FINAL_Z_BASE + dz, frameColor);
    }

    for (let dx = 0; dx < width; dx += 1) {
      pushVoxel(voxels, startX + dx, FINAL_Y + 1, FINAL_Z_BASE + FINAL_HEIGHT - 1, frameColor);
    }

    const sectionCenter: Point3 = {
      x: startX + Math.floor(width / 2),
      y: FINAL_Y + 1,
      z: FINAL_Z_BASE + Math.floor(FINAL_HEIGHT / 2),
    };

    const markerHeight = 2 + (sectionIndex % 3);
    for (let h = 0; h < markerHeight; h += 1) {
      pushVoxel(
        voxels,
        sectionCenter.x,
        FINAL_Y + 2,
        FINAL_Z_BASE + FINAL_HEIGHT + h,
        winnerPalette?.accent ?? "#D4A82A",
      );
    }

    if (showPipeline && options.showFlows) {
      const from = filterCenters[sectionKey];
      if (from) {
        pushBridge(voxels, from, sectionCenter, winnerPalette?.distilled ?? "#8A8678", 3);
      }
    }

    cursorX += width;
    if (sectionIndex < data.sectionOrder.length - 1) {
      for (let gap = 0; gap < SECTION_GAP; gap += 1) {
        for (let dz = 0; dz < FINAL_HEIGHT; dz += 1) {
          pushVoxel(voxels, cursorX + gap, FINAL_Y, FINAL_Z_BASE + dz, "#0D0E16");
          pushVoxel(voxels, cursorX + gap, FINAL_Y + 1, FINAL_Z_BASE + dz, "#171827");
        }
      }
      cursorX += SECTION_GAP;
    }
  });

  if (showPipeline && options.showDeadPaths) {
    data.pyramid.levels.forEach((level, index) => {
      if (level.discarded <= 0) return;
      const height = scaleToRange(level.discarded, 1, 16, 1, 5);
      pushBlock(voxels, 74, 48 + index * 4, 1, 2, 2, height, "#343447");
    });
  }

  const bounds = voxels.reduce(
    (acc, voxel) => ({
      x: Math.max(acc.x, voxel.x),
      y: Math.max(acc.y, voxel.y),
      z: Math.max(acc.z, voxel.z),
    }),
    { x: 1, y: 1, z: 1 },
  );

  const normalizer = finalCellCount || 1;
  const normalizedContribution = Object.fromEntries(
    voices.map((voice) => [voice.voice, (contributionByVoice[voice.voice] ?? 0) / normalizer]),
  );

  return {
    voxels,
    rows: Math.max(bounds.x + 3, 82),
    cols: Math.max(bounds.y + 3, 100),
    depth: Math.max(bounds.z + 4, 28),
    contributionByVoice: normalizedContribution,
  };
}
