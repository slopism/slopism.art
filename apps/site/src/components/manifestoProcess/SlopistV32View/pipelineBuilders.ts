import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { normalizeModel } from "../SlopistV25View/sceneCore";
import type { Point3, VoxVoxel } from "../SlopistV25View/sceneCore";
import {
  clusterAnchor,
  DRAFT_BRANCH_OFFSETS,
  PANEL_Z_BASE,
  panelCenter,
  pushBurrowChamber,
  pushLatticePanel,
  pushThread,
  scale,
} from "./geometry";
import type { V32SceneOptions, V32Voice } from "./types";

export type StageHubs = {
  research: Point3;
  drafts: Point3;
  modelFinals: Point3;
  converted: Point3;
  blind: Point3;
  synthesis: Point3;
};

export type CenterStore = {
  research: Record<string, Point3>;
  drafts: Record<string, Point3[]>;
  modelFinals: Record<string, Point3>;
  converted: Record<string, Point3>;
  blind: Record<string, Point3>;
  synthesis: Record<string, Point3>;
  candidates: Record<string, Record<string, Point3>>;
  winners: Record<string, Point3>;
  final: Record<string, Point3>;
};

type SharedArgs = {
  data: ManifestoProcessData;
  voices: V32Voice[];
  voiceMap: Record<string, V32Voice>;
  voxels: VoxVoxel[];
  options: V32SceneOptions;
  stageHubs: StageHubs;
  centers: CenterStore;
};

export function createCenterStore(): CenterStore {
  return {
    research: {},
    drafts: {},
    modelFinals: {},
    converted: {},
    blind: {},
    synthesis: {},
    candidates: {},
    winners: {},
    final: {},
  };
}

export function buildModelClusterStages({
  data,
  voices,
  voiceMap,
  voxels,
  options,
  stageHubs,
  centers,
}: SharedArgs) {
  data.phases.drafts.perModel.forEach((entry, modelIndex) => {
    const voice = voices[modelIndex];
    const voiceId = voice.voice;

    const researchAnchor = clusterAnchor(voice.orbitIndex, "research");
    const draftsAnchor = clusterAnchor(voice.orbitIndex, "drafts");
    const modelFinalAnchor = clusterAnchor(voice.orbitIndex, "modelFinals");

    const analysis = data.phases.research.analyses.find(
      (item) => normalizeModel(item.model) === normalizeModel(entry.model),
    );

    const researchWidth = 6;
    const researchHeight = scale(analysis?.words ?? 1500, 800, 2600, 8, 16);
    const researchX = researchAnchor.x - 2;

    pushLatticePanel(voxels, voiceMap, {
      x: researchX,
      y: researchAnchor.y,
      z: PANEL_Z_BASE,
      width: researchWidth,
      height: researchHeight,
      sourceVoices: [voiceId],
      seed: modelIndex * 97 + 11,
      frameColor: voice.palette.accent,
    });

    centers.research[voiceId] = panelCenter(researchX, researchAnchor.y, PANEL_Z_BASE, researchWidth, researchHeight);
    pushBurrowChamber(voxels, centers.research[voiceId], voice.palette.noise, modelIndex * 13 + 3, 4);

    const researchSatellites = [
      { x: -5, y: -3 },
      { x: 4, y: 3 },
    ] as const;

    researchSatellites.forEach((offset, satelliteIndex) => {
      const width = 3;
      const height = 3 + ((modelIndex + satelliteIndex) % 2);
      const x = researchAnchor.x + offset.x;
      const y = researchAnchor.y + offset.y;

      pushLatticePanel(voxels, voiceMap, {
        x,
        y,
        z: PANEL_Z_BASE,
        width,
        height,
        sourceVoices: [voiceId],
        seed: modelIndex * 131 + satelliteIndex * 13,
        frameColor: voice.palette.accent,
      });

      if (options.showPipeline && options.showFlows) {
        const satelliteCenter = panelCenter(x, y, PANEL_Z_BASE, width, height);
        pushThread(voxels, satelliteCenter, centers.research[voiceId], voice.palette.draft[satelliteIndex], 3, 0.8, 4);
      }
    });

    if (options.showPipeline && options.showFlows) {
      pushThread(voxels, centers.research[voiceId], stageHubs.research, voice.palette.distilled, 3, 0.7, 6);
    }

    centers.drafts[voiceId] = [];

    entry.drafts.forEach((draft, draftIndex) => {
      const offset = DRAFT_BRANCH_OFFSETS[draftIndex] ?? { x: 0, y: 0 };
      const draftWidth = 4;
      const draftHeight = scale(draft.words, 520, 920, 6, 12);
      const draftX = draftsAnchor.x + offset.x;
      const draftY = draftsAnchor.y + offset.y;

      pushLatticePanel(voxels, voiceMap, {
        x: draftX,
        y: draftY,
        z: PANEL_Z_BASE,
        width: draftWidth,
        height: draftHeight,
        sourceVoices: [voiceId],
        seed: modelIndex * 193 + draftIndex * 19,
        frameColor: voice.palette.accent,
      });

      const center = panelCenter(draftX, draftY, PANEL_Z_BASE, draftWidth, draftHeight);
      centers.drafts[voiceId].push(center);

      if (options.showPipeline && options.showFlows) {
        pushThread(voxels, centers.research[voiceId], center, voice.palette.draft[draftIndex], 4, 0.8, 4);
      }
    });

    if (options.showPipeline && options.showFlows) {
      const draftHubCenter = panelCenter(draftsAnchor.x - 1, draftsAnchor.y, PANEL_Z_BASE, 3, 3);
      pushLatticePanel(voxels, voiceMap, {
        x: draftsAnchor.x - 1,
        y: draftsAnchor.y,
        z: PANEL_Z_BASE,
        width: 3,
        height: 3,
        sourceVoices: [voiceId],
        seed: modelIndex * 211 + 23,
        frameColor: voice.palette.accent,
      });

      centers.drafts[voiceId].forEach((center) => {
        pushThread(voxels, center, draftHubCenter, voice.palette.distilled, 2, 0.6, 4);
      });
      pushThread(voxels, draftHubCenter, stageHubs.drafts, voice.palette.distilled, 2, 0.6, 5);
    }

    const modelFinalWidth = 6;
    const modelFinalHeight = scale(entry.final.words, 620, 940, 7, 13);
    const modelFinalX = modelFinalAnchor.x - 2;

    pushLatticePanel(voxels, voiceMap, {
      x: modelFinalX,
      y: modelFinalAnchor.y,
      z: PANEL_Z_BASE,
      width: modelFinalWidth,
      height: modelFinalHeight,
      sourceVoices: [voiceId],
      seed: modelIndex * 223 + 31,
      frameColor: voice.palette.accent,
    });

    centers.modelFinals[voiceId] = panelCenter(
      modelFinalX,
      modelFinalAnchor.y,
      PANEL_Z_BASE,
      modelFinalWidth,
      modelFinalHeight,
    );
    pushBurrowChamber(voxels, centers.modelFinals[voiceId], voice.palette.noise, modelIndex * 17 + 7, 5);

    if (options.showPipeline && options.showFlows) {
      centers.drafts[voiceId].forEach((center, index) => {
        pushThread(voxels, center, centers.modelFinals[voiceId], voice.palette.draft[index], 4, 0.7, 4);
      });
      pushThread(voxels, centers.modelFinals[voiceId], stageHubs.modelFinals, voice.palette.distilled, 3, 0.8, 6);
    }
  });
}

export function buildConversionStages({
  data,
  voiceMap,
  voxels,
  options,
  stageHubs,
  centers,
}: Omit<SharedArgs, "voices">) {
  data.phases.format.converted.forEach((entry, index) => {
    const voice = voiceMap[entry.voice];
    const anchor = clusterAnchor(voice?.orbitIndex ?? index, "converted");
    const width = 6;
    const height = scale(entry.words, 520, 1800, 7, 15);
    const x = anchor.x - 2;

    pushLatticePanel(voxels, voiceMap, {
      x,
      y: anchor.y,
      z: PANEL_Z_BASE,
      width,
      height,
      sourceVoices: [entry.voice],
      seed: index * 257 + 37,
      frameColor: voice?.palette.accent,
    });

    centers.converted[entry.voice] = panelCenter(x, anchor.y, PANEL_Z_BASE, width, height);
    pushBurrowChamber(voxels, centers.converted[entry.voice], voice?.palette.noise ?? "#2A2E3F", index * 19 + 5, 4);

    if (options.showPipeline && options.showFlows && centers.modelFinals[entry.voice]) {
      pushThread(voxels, centers.modelFinals[entry.voice], centers.converted[entry.voice], voice?.palette.distilled ?? "#8A8678", 4, 0.8);
      pushThread(voxels, centers.converted[entry.voice], stageHubs.converted, voice?.palette.distilled ?? "#8A8678", 3, 0.6, 6);
    }
  });

  data.phases.blindAnalysis.forEach((entry, index) => {
    const voice = voiceMap[entry.voice];
    const anchor = clusterAnchor(voice?.orbitIndex ?? index, "blind");
    const width = 6;
    const height = scale(entry.words, 720, 1500, 6, 14);
    const x = anchor.x - 2;

    pushLatticePanel(voxels, voiceMap, {
      x,
      y: anchor.y,
      z: PANEL_Z_BASE,
      width,
      height,
      sourceVoices: [entry.voice],
      seed: index * 283 + 41,
      frameColor: voice?.palette.accent,
    });

    centers.blind[entry.voice] = panelCenter(x, anchor.y, PANEL_Z_BASE, width, height);
    pushBurrowChamber(voxels, centers.blind[entry.voice], voice?.palette.noise ?? "#2A2E3F", index * 23 + 11, 4);

    if (options.showPipeline && options.showFlows && centers.converted[entry.voice]) {
      pushThread(voxels, centers.converted[entry.voice], centers.blind[entry.voice], voice?.palette.distilled ?? "#8A8678", 3, 0.6);
      pushThread(voxels, centers.blind[entry.voice], stageHubs.blind, voice?.palette.distilled ?? "#8A8678", 2, 0.6, 6);
    }
  });

  data.phases.synthesis.forEach((entry, index) => {
    const voice = voiceMap[entry.voice];
    const anchor = clusterAnchor(voice?.orbitIndex ?? index, "synthesis");
    const pseudoWords = Object.values(entry.sectionSourceCounts).reduce((acc, value) => acc + value, 0) * 55;
    const width = 7;
    const height = scale(pseudoWords, 700, 1600, 7, 15);
    const x = anchor.x - 2;

    pushLatticePanel(voxels, voiceMap, {
      x,
      y: anchor.y,
      z: PANEL_Z_BASE,
      width,
      height,
      sourceVoices: [entry.voice],
      seed: index * 313 + 43,
      frameColor: voice?.palette.accent,
    });

    centers.synthesis[entry.voice] = panelCenter(x, anchor.y, PANEL_Z_BASE, width, height);
    pushBurrowChamber(voxels, centers.synthesis[entry.voice], voice?.palette.noise ?? "#2A2E3F", index * 29 + 13, 4);

    if (options.showPipeline && options.showFlows && centers.blind[entry.voice]) {
      pushThread(voxels, centers.blind[entry.voice], centers.synthesis[entry.voice], voice?.palette.distilled ?? "#8A8678", 4, 0.8);
      pushThread(voxels, centers.synthesis[entry.voice], stageHubs.synthesis, voice?.palette.distilled ?? "#8A8678", 3, 0.6, 6);
    }
  });
}
