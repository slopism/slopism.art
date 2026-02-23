import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { normalizeModel, resolvePalette } from "../SlopistV25View/sceneCore";
import type { Point3, VoxVoxel } from "../SlopistV25View/sceneCore";
import {
  buildSectionLayout,
  CANDIDATE_FAN_OFFSETS,
  DRAFT_TRIAD_OFFSETS,
  modelAnchor,
  plateCenter,
  pushPlateUV,
  pushStageCut,
  pushTunnel,
  scale,
  STAGE_T,
  type StageKey,
  words,
} from "./geometry";
import type { V33Scene, V33SceneOptions, V33Voice } from "./types";

export type { V33Scene, V33SceneOptions, V33Voice } from "./types";

const STAGE_ORDER: StageKey[] = [
  "research",
  "drafts",
  "modelFinals",
  "converted",
  "blind",
  "synthesis",
  "candidates",
  "winners",
  "final",
];

type CenterStore = {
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

function createCenterStore(): CenterStore {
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

export function buildV33Voices(data: ManifestoProcessData): V33Voice[] {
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

export function buildV33Scene(
  data: ManifestoProcessData,
  voices: V33Voice[],
  options: V33SceneOptions,
): V33Scene {
  const voxels: VoxVoxel[] = [];
  const voiceMap = Object.fromEntries(voices.map((voice) => [voice.voice, voice]));
  const centers = createCenterStore();
  const sectionLayout = buildSectionLayout(data);

  if (options.showPipeline && options.showStageRings) {
    STAGE_ORDER.forEach((stage) => pushStageCut(voxels, stage));
  }

  data.phases.drafts.perModel.forEach((entry, modelIndex) => {
    const voice = voices[modelIndex];
    const voiceId = voice.voice;

    const researchAnchor = modelAnchor(modelIndex, "research");
    const researchAnalysis = data.phases.research.analyses.find(
      (item) => normalizeModel(item.model) === normalizeModel(entry.model),
    );

    const researchWidth = scale(researchAnalysis?.words ?? 1500, 800, 2600, 7, 11);
    const researchHeight = scale(researchAnalysis?.words ?? 1500, 800, 2600, 5, 9);
    pushPlateUV(voxels, voiceMap, {
      centerX: researchAnchor.x,
      centerY: researchAnchor.y,
      t: researchAnchor.t,
      width: researchWidth,
      height: researchHeight,
      sourceVoices: [voiceId],
      seed: modelIndex * 101 + 7,
      frameColor: voice.palette.accent,
    });
    centers.research[voiceId] = plateCenter(researchAnchor.x, researchAnchor.y, researchAnchor.t);

    centers.drafts[voiceId] = [];
    const draftAnchor = modelAnchor(modelIndex, "drafts");

    entry.drafts.forEach((draft, draftIndex) => {
      const offset = DRAFT_TRIAD_OFFSETS[draftIndex] ?? { x: 0, y: 0 };
      const centerX = draftAnchor.x + offset.x;
      const centerY = draftAnchor.y + offset.y;

      pushPlateUV(voxels, voiceMap, {
        centerX,
        centerY,
        t: draftAnchor.t,
        width: scale(draft.words, 520, 920, 5, 8),
        height: scale(draft.words, 520, 920, 4, 6),
        sourceVoices: [voiceId],
        seed: modelIndex * 151 + draftIndex * 13,
        frameColor: voice.palette.accent,
      });

      const draftCenter = plateCenter(centerX, centerY, draftAnchor.t);
      centers.drafts[voiceId].push(draftCenter);

      if (options.showPipeline && options.showFlows) {
        pushTunnel(voxels, centers.research[voiceId], draftCenter, voice.palette.draft[draftIndex], 0.9, 2);
      }
    });

    const modelFinalAnchor = modelAnchor(modelIndex, "modelFinals");
    pushPlateUV(voxels, voiceMap, {
      centerX: modelFinalAnchor.x,
      centerY: modelFinalAnchor.y,
      t: modelFinalAnchor.t,
      width: scale(entry.final.words, 620, 940, 7, 10),
      height: scale(entry.final.words, 620, 940, 5, 8),
      sourceVoices: [voiceId],
      seed: modelIndex * 191 + 17,
      frameColor: voice.palette.accent,
    });
    centers.modelFinals[voiceId] = plateCenter(modelFinalAnchor.x, modelFinalAnchor.y, modelFinalAnchor.t);

    if (options.showPipeline && options.showFlows) {
      centers.drafts[voiceId].forEach((draftCenter, draftIndex) => {
        pushTunnel(voxels, draftCenter, centers.modelFinals[voiceId], voice.palette.draft[draftIndex], 0.8, 2);
      });
    }
  });

  data.phases.format.converted.forEach((entry, index) => {
    const voice = voiceMap[entry.voice];
    const anchor = modelAnchor(voice?.orbitIndex ?? index, "converted");

    pushPlateUV(voxels, voiceMap, {
      centerX: anchor.x,
      centerY: anchor.y,
      t: anchor.t,
      width: scale(entry.words, 520, 1800, 7, 10),
      height: scale(entry.words, 520, 1800, 5, 8),
      sourceVoices: [entry.voice],
      seed: index * 227 + 19,
      frameColor: voice?.palette.accent,
    });

    centers.converted[entry.voice] = plateCenter(anchor.x, anchor.y, anchor.t);

    if (options.showPipeline && options.showFlows && centers.modelFinals[entry.voice]) {
      pushTunnel(voxels, centers.modelFinals[entry.voice], centers.converted[entry.voice], voice?.palette.distilled ?? "#8A8678", 1, 2);
    }
  });

  data.phases.blindAnalysis.forEach((entry, index) => {
    const voice = voiceMap[entry.voice];
    const anchor = modelAnchor(voice?.orbitIndex ?? index, "blind");

    pushPlateUV(voxels, voiceMap, {
      centerX: anchor.x,
      centerY: anchor.y,
      t: anchor.t,
      width: scale(entry.words, 720, 1500, 6, 9),
      height: scale(entry.words, 720, 1500, 4, 7),
      sourceVoices: [entry.voice],
      seed: index * 257 + 23,
      frameColor: voice?.palette.accent,
    });

    centers.blind[entry.voice] = plateCenter(anchor.x, anchor.y, anchor.t);

    if (options.showPipeline && options.showFlows && centers.converted[entry.voice]) {
      pushTunnel(voxels, centers.converted[entry.voice], centers.blind[entry.voice], voice?.palette.distilled ?? "#8A8678", 1, 2);
    }
  });

  data.phases.synthesis.forEach((entry, index) => {
    const voice = voiceMap[entry.voice];
    const anchor = modelAnchor(voice?.orbitIndex ?? index, "synthesis");
    const pseudoWords = Object.values(entry.sectionSourceCounts).reduce((acc, value) => acc + value, 0) * 55;

    pushPlateUV(voxels, voiceMap, {
      centerX: anchor.x,
      centerY: anchor.y,
      t: anchor.t,
      width: scale(pseudoWords, 700, 1600, 7, 10),
      height: scale(pseudoWords, 700, 1600, 5, 8),
      sourceVoices: [entry.voice],
      seed: index * 281 + 29,
      frameColor: voice?.palette.accent,
    });

    centers.synthesis[entry.voice] = plateCenter(anchor.x, anchor.y, anchor.t);

    if (options.showPipeline && options.showFlows && centers.blind[entry.voice]) {
      pushTunnel(voxels, centers.blind[entry.voice], centers.synthesis[entry.voice], voice?.palette.distilled ?? "#8A8678", 1, 2);
    }
  });

  sectionLayout.forEach((layout, sectionIndex) => {
    const ballot = data.ballots.find((item) => item.section === layout.key);
    if (!ballot) return;

    centers.candidates[layout.key] = {};

    ballot.candidates.forEach((candidate, candidateIndex) => {
      const offset = CANDIDATE_FAN_OFFSETS[candidateIndex] ?? { x: 0, y: 0 };
      const centerX = layout.centerX + offset.x;
      const centerY = layout.centerY + offset.y;
      const voice = voiceMap[candidate.voice];

      pushPlateUV(voxels, voiceMap, {
        centerX,
        centerY,
        t: STAGE_T.candidates,
        width: Math.max(3, Math.round(layout.width * 0.68)),
        height: Math.max(3, Math.round(layout.height * 0.68)),
        sourceVoices: [candidate.voice],
        seed: sectionIndex * 313 + candidateIndex * 37,
        frameColor: voice?.palette.accent,
      });

      centers.candidates[layout.key][candidate.voice] = plateCenter(centerX, centerY, STAGE_T.candidates);

      if (options.showPipeline && options.showFlows && centers.synthesis[candidate.voice]) {
        pushTunnel(voxels, centers.synthesis[candidate.voice], centers.candidates[layout.key][candidate.voice], voice?.palette.distilled ?? "#8A8678", 1, 2);
      }
    });
  });

  const contributionCounts: Record<string, number> = {};
  let totalFinalCells = 0;

  sectionLayout.forEach((layout, sectionIndex) => {
    const section = data.sections[layout.key];
    const winnerVoice = section.selectedSynthesis?.voice;
    const winnerPalette = winnerVoice ? voiceMap[winnerVoice]?.palette : undefined;

    pushPlateUV(voxels, voiceMap, {
      centerX: layout.centerX,
      centerY: layout.centerY,
      t: STAGE_T.winners,
      width: layout.width,
      height: layout.height,
      sourceVoices: winnerVoice ? [winnerVoice] : section.sourceVoices.map((item) => item.voice),
      seed: sectionIndex * 337 + 41,
      frameColor: winnerPalette?.accent,
    });

    centers.winners[layout.key] = plateCenter(layout.centerX, layout.centerY, STAGE_T.winners);

    if (options.showPipeline && options.showFlows) {
      const sectionCandidates = centers.candidates[layout.key] ?? {};
      Object.entries(sectionCandidates).forEach(([voiceId, candidateCenter]) => {
        const tunnelColor = voiceMap[voiceId]?.palette.distilled ?? "#8A8678";
        pushTunnel(voxels, candidateCenter, centers.winners[layout.key], tunnelColor, 0.8, 2);
      });
    }

    const finalWidth = layout.width + 1;
    const finalHeight = layout.height + 1;
    const sourceVoices = section.sourceVoices.map((item) => item.voice);

    pushPlateUV(voxels, voiceMap, {
      centerX: layout.centerX,
      centerY: layout.centerY,
      t: STAGE_T.final,
      width: finalWidth,
      height: finalHeight,
      sourceVoices,
      seed: sectionIndex * 359 + 43,
      frameColor: winnerPalette?.accent,
    });

    centers.final[layout.key] = plateCenter(layout.centerX, layout.centerY, STAGE_T.final);

    if (options.showPipeline && options.showFlows) {
      pushTunnel(voxels, centers.winners[layout.key], centers.final[layout.key], winnerPalette?.distilled ?? "#8A8678", 0.6, 1);
    }

    const finalCells = finalWidth * finalHeight;
    sourceVoices.forEach((voiceId) => {
      contributionCounts[voiceId] = (contributionCounts[voiceId] ?? 0) + finalCells / sourceVoices.length;
    });
    totalFinalCells += finalCells;
  });

  if (options.showPipeline && options.showDeadPaths) {
    data.pyramid.levels.forEach((level, index) => {
      if (level.discarded <= 0) return;

      const centerX = 92 + (index % 3) * 8;
      const centerY = 24 + Math.floor(index / 3) * 9;
      const t = STAGE_T.converted + index;
      const width = 3;
      const height = scale(level.discarded, 1, 16, 2, 5);

      pushPlateUV(voxels, voiceMap, {
        centerX,
        centerY,
        t,
        width,
        height,
        sourceVoices: [],
        seed: index * 379 + 47,
        frameColor: "#3A3D4C",
      });

      if (options.showFlows) {
        const from = centers.modelFinals[voices[index % voices.length]?.voice ?? ""];
        const to = plateCenter(centerX, centerY, t);
        if (from) pushTunnel(voxels, from, to, "#2B2E3B", 1, 2);
      }
    });
  }

  const bounds = voxels.reduce(
    (acc, voxel) => ({
      minX: Math.min(acc.minX, voxel.x),
      minY: Math.min(acc.minY, voxel.y),
      minZ: Math.min(acc.minZ, voxel.z),
      maxX: Math.max(acc.maxX, voxel.x),
      maxY: Math.max(acc.maxY, voxel.y),
      maxZ: Math.max(acc.maxZ, voxel.z),
    }),
    {
      minX: Number.POSITIVE_INFINITY,
      minY: Number.POSITIVE_INFINITY,
      minZ: Number.POSITIVE_INFINITY,
      maxX: 1,
      maxY: 1,
      maxZ: 1,
    },
  );

  const shiftX = Number.isFinite(bounds.minX) ? 56 - Math.round((bounds.minX + bounds.maxX) / 2) : 0;
  const shiftY = Number.isFinite(bounds.minY) ? 78 - Math.round((bounds.minY + bounds.maxY) / 2) : 0;

  if (shiftX !== 0 || shiftY !== 0) {
    voxels.forEach((voxel) => {
      voxel.x += shiftX;
      voxel.y += shiftY;
    });
    bounds.maxX += shiftX;
    bounds.maxY += shiftY;
  }

  const normalizer = totalFinalCells || 1;
  const contributionByVoice = Object.fromEntries(
    voices.map((voice) => [voice.voice, (contributionCounts[voice.voice] ?? 0) / normalizer]),
  );

  return {
    voxels,
    rows: Math.max(bounds.maxX + 6, 118),
    cols: Math.max(bounds.maxY + 6, 166),
    depth: Math.max(bounds.maxZ + 8, STAGE_T.final + 18),
    contributionByVoice,
  };
}
