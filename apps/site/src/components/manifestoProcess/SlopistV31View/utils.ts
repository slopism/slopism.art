import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { normalizeModel, resolvePalette } from "../SlopistV25View/sceneCore";
import type { VoxVoxel } from "../SlopistV25View/sceneCore";
import { buildSectionLayout, pushStageRing, pushThread, stageCenter } from "./geometry";
import { buildDeadPathArchive, buildVotingAndFinal } from "./finalBuilders";
import {
  buildConversionStages,
  buildModelClusterStages,
  createCenterStore,
} from "./pipelineBuilders";
import type { V31Scene, V31SceneOptions, V31Voice } from "./types";

export type { V31Scene, V31SceneOptions, V31Voice } from "./types";

const CLUSTER_STAGES = ["research", "drafts", "modelFinals", "converted", "blind", "synthesis"] as const;

function hubColor(index: number) {
  return index % 2 === 0 ? "#1A2034" : "#1D2438";
}

export function buildV31Voices(data: ManifestoProcessData): V31Voice[] {
  return data.phases.drafts.perModel.map((entry, index) => {
    const voice = data.voices.find((item) => normalizeModel(item.model) === normalizeModel(entry.model));

    return {
      voice: voice?.id ?? entry.modelId,
      model: entry.model,
      orbitIndex: index,
      palette: resolvePalette(entry.model),
    };
  });
}

export function buildV31Scene(
  data: ManifestoProcessData,
  voices: V31Voice[],
  options: V31SceneOptions,
): V31Scene {
  const voxels: VoxVoxel[] = [];
  const voiceMap = Object.fromEntries(voices.map((voice) => [voice.voice, voice]));
  const sectionLayout = buildSectionLayout(data);
  const centers = createCenterStore();

  const stageHubs = {
    research: stageCenter("research"),
    drafts: stageCenter("drafts"),
    modelFinals: stageCenter("modelFinals"),
    converted: stageCenter("converted"),
    blind: stageCenter("blind"),
    synthesis: stageCenter("synthesis"),
  };

  if (options.showPipeline && options.showStageRings) {
    CLUSTER_STAGES.forEach((stage) => {
      pushStageRing(voxels, stage);
    });
  }

  if (options.showPipeline && options.showFlows) {
    CLUSTER_STAGES.forEach((stage, index) => {
      if (index >= CLUSTER_STAGES.length - 1) return;
      const nextStage = CLUSTER_STAGES[index + 1];
      pushThread(voxels, stageHubs[stage], stageHubs[nextStage], hubColor(index), 6, 1.1, 7);
    });
  }

  buildModelClusterStages({
    data,
    voices,
    voiceMap,
    voxels,
    options,
    stageHubs,
    centers,
  });

  buildConversionStages({
    data,
    voiceMap,
    voxels,
    options,
    stageHubs,
    centers,
  });

  const { contributionCounts, totalFinalCells } = buildVotingAndFinal({
    data,
    voiceMap,
    voxels,
    options,
    centers,
    sectionLayout,
  });

  buildDeadPathArchive({
    data,
    voiceMap,
    voxels,
    options,
    stageHubs,
  });

  const extents = voxels.reduce(
    (acc, voxel) => ({
      minX: Math.min(acc.minX, voxel.x),
      minY: Math.min(acc.minY, voxel.y),
      maxX: Math.max(acc.maxX, voxel.x),
      maxY: Math.max(acc.maxY, voxel.y),
    }),
    { minX: Number.POSITIVE_INFINITY, minY: Number.POSITIVE_INFINITY, maxX: 1, maxY: 1 },
  );

  const sceneCenterX = Math.round((extents.minX + extents.maxX) / 2);
  const sceneCenterY = Math.round((extents.minY + extents.maxY) / 2);
  const shiftX = 56 - sceneCenterX;
  const shiftY = 78 - sceneCenterY;

  if (Number.isFinite(extents.minX) && (shiftX !== 0 || shiftY !== 0)) {
    voxels.forEach((voxel) => {
      voxel.x += shiftX;
      voxel.y += shiftY;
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

  const normalizer = totalFinalCells || 1;
  const contributionByVoice = Object.fromEntries(
    voices.map((voice) => [voice.voice, (contributionCounts[voice.voice] ?? 0) / normalizer]),
  );

  return {
    voxels,
    rows: Math.max(bounds.x + 4, 108),
    cols: Math.max(bounds.y + 4, 152),
    depth: Math.max(bounds.z + 6, 36),
    contributionByVoice,
  };
}
