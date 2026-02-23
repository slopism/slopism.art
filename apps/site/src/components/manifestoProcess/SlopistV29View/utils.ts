import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { normalizeModel, resolvePalette, pushVoxel } from "../SlopistV25View/sceneCore";
import type { Point3, VoxVoxel } from "../SlopistV25View/sceneCore";
import {
  buildSectionLayout,
  CANDIDATE_Z_STACK,
  DRAFT_OFFSETS,
  PANEL_Z_BASE,
  panelCenter,
  pushFlow,
  pushLatticePanel,
  scale,
  SECTION_GAP,
  STAGE_Y,
  VOICE_FORMATION,
  VOICE_START_X,
  VOICE_STEP_X,
  words,
} from "./geometry";
import type { V29Scene, V29SceneOptions, V29Voice } from "./types";

export type { V29Scene, V29SceneOptions, V29Voice } from "./types";

export function buildV29Voices(data: ManifestoProcessData): V29Voice[] {
  return data.phases.drafts.perModel.map((entry, index) => {
    const voice = data.voices.find((item) => normalizeModel(item.model) === normalizeModel(entry.model));
    const formation =
      VOICE_FORMATION[index] ?? {
        laneX: VOICE_START_X + index * VOICE_STEP_X,
        laneYOffset: 0,
      };

    return {
      voice: voice?.id ?? entry.modelId,
      model: entry.model,
      laneX: formation.laneX,
      laneYOffset: formation.laneYOffset,
      palette: resolvePalette(entry.model),
    };
  });
}

export function buildV29Scene(
  data: ManifestoProcessData,
  voices: V29Voice[],
  options: V29SceneOptions,
): V29Scene {
  const voxels: VoxVoxel[] = [];
  const voiceMap = Object.fromEntries(voices.map((voice) => [voice.voice, voice]));
  const sectionLayout = buildSectionLayout(data);

  const researchCenters: Record<string, Point3> = {};
  const draftCenters: Record<string, Point3[]> = {};
  const modelFinalCenters: Record<string, Point3> = {};
  const convertedCenters: Record<string, Point3> = {};
  const blindCenters: Record<string, Point3> = {};
  const synthesisCenters: Record<string, Point3> = {};
  const candidateCenters: Record<string, Record<string, Point3>> = {};
  const winnerCenters: Record<string, Point3> = {};
  const finalCenters: Record<string, Point3> = {};

  data.phases.drafts.perModel.forEach((entry, modelIndex) => {
    const voice = voices[modelIndex];
    const voiceId = voice.voice;
    const researchY = STAGE_Y.research + voice.laneYOffset;
    const draftsY = STAGE_Y.drafts + voice.laneYOffset;
    const modelFinalY = STAGE_Y.modelFinals + voice.laneYOffset;

    const analysis = data.phases.research.analyses.find(
      (item) => normalizeModel(item.model) === normalizeModel(entry.model),
    );

    const researchWidth = 6;
    const researchHeight = scale(analysis?.words ?? 1500, 800, 2600, 7, 15);
    const researchX = voice.laneX - 1;

    pushLatticePanel(voxels, voiceMap, {
      x: researchX,
      y: researchY,
      z: PANEL_Z_BASE,
      width: researchWidth,
      height: researchHeight,
      sourceVoices: [voiceId],
      seed: modelIndex * 101 + 1,
      frameColor: voice.palette.accent,
    });
    researchCenters[voiceId] = panelCenter(researchX, researchY, PANEL_Z_BASE, researchWidth, researchHeight);

    draftCenters[voiceId] = [];
    entry.drafts.forEach((draft, draftIndex) => {
      const draftWidth = 4;
      const draftHeight = scale(draft.words, 520, 920, 6, 12);
      const draftX = voice.laneX + DRAFT_OFFSETS[draftIndex];

      pushLatticePanel(voxels, voiceMap, {
        x: draftX,
        y: draftsY,
        z: PANEL_Z_BASE,
        width: draftWidth,
        height: draftHeight,
        sourceVoices: [voiceId],
        seed: modelIndex * 131 + draftIndex * 11,
        frameColor: voice.palette.accent,
      });

      const center = panelCenter(draftX, draftsY, PANEL_Z_BASE, draftWidth, draftHeight);
      draftCenters[voiceId].push(center);

      if (options.showFlows && options.showPipeline) {
        pushFlow(voxels, researchCenters[voiceId], center, voice.palette.draft[draftIndex], 3);
      }
    });

    const modelFinalWidth = 6;
    const modelFinalHeight = scale(entry.final.words, 620, 940, 7, 13);
    const modelFinalX = voice.laneX - 1;

    pushLatticePanel(voxels, voiceMap, {
      x: modelFinalX,
      y: modelFinalY,
      z: PANEL_Z_BASE,
      width: modelFinalWidth,
      height: modelFinalHeight,
      sourceVoices: [voiceId],
      seed: modelIndex * 173 + 3,
      frameColor: voice.palette.accent,
    });

    modelFinalCenters[voiceId] = panelCenter(
      modelFinalX,
      modelFinalY,
      PANEL_Z_BASE,
      modelFinalWidth,
      modelFinalHeight,
    );

    if (options.showFlows && options.showPipeline) {
      draftCenters[voiceId].forEach((center, idx) => {
        pushFlow(voxels, center, modelFinalCenters[voiceId], voice.palette.draft[idx], 3);
      });
    }
  });

  data.phases.format.converted.forEach((entry, index) => {
    const voice = voiceMap[entry.voice];
    const width = 6;
    const height = scale(entry.words, 520, 1800, 7, 16);
    const x = (voice?.laneX ?? VOICE_START_X + index * VOICE_STEP_X) - 1;
    const y = STAGE_Y.converted + (voice?.laneYOffset ?? 0);

    pushLatticePanel(voxels, voiceMap, {
      x,
      y,
      z: PANEL_Z_BASE,
      width,
      height,
      sourceVoices: [entry.voice],
      seed: index * 211 + 7,
      frameColor: voice?.palette.accent,
    });
    convertedCenters[entry.voice] = panelCenter(x, y, PANEL_Z_BASE, width, height);

    if (options.showFlows && options.showPipeline && modelFinalCenters[entry.voice]) {
      pushFlow(
        voxels,
        modelFinalCenters[entry.voice],
        convertedCenters[entry.voice],
        voice?.palette.distilled ?? "#8A8678",
        3,
      );
    }
  });

  data.phases.blindAnalysis.forEach((entry, index) => {
    const voice = voiceMap[entry.voice];
    const width = 6;
    const height = scale(entry.words, 720, 1500, 6, 14);
    const x = (voice?.laneX ?? VOICE_START_X + index * VOICE_STEP_X) - 1;
    const y = STAGE_Y.blind + (voice?.laneYOffset ?? 0);

    pushLatticePanel(voxels, voiceMap, {
      x,
      y,
      z: PANEL_Z_BASE,
      width,
      height,
      sourceVoices: [entry.voice],
      seed: index * 241 + 13,
      frameColor: voice?.palette.accent,
    });
    blindCenters[entry.voice] = panelCenter(x, y, PANEL_Z_BASE, width, height);

    if (options.showFlows && options.showPipeline && convertedCenters[entry.voice]) {
      pushFlow(voxels, convertedCenters[entry.voice], blindCenters[entry.voice], voice?.palette.distilled ?? "#8A8678", 3);
    }
  });

  data.phases.synthesis.forEach((entry, index) => {
    const voice = voiceMap[entry.voice];
    const pseudoWords = Object.values(entry.sectionSourceCounts).reduce((acc, value) => acc + value, 0) * 55;
    const width = 7;
    const height = scale(pseudoWords, 700, 1600, 7, 15);
    const x = (voice?.laneX ?? VOICE_START_X + index * VOICE_STEP_X) - 2;
    const y = STAGE_Y.synthesis + (voice?.laneYOffset ?? 0);

    pushLatticePanel(voxels, voiceMap, {
      x,
      y,
      z: PANEL_Z_BASE,
      width,
      height,
      sourceVoices: [entry.voice],
      seed: index * 271 + 17,
      frameColor: voice?.palette.accent,
    });

    synthesisCenters[entry.voice] = panelCenter(x, y, PANEL_Z_BASE, width, height);

    if (options.showFlows && options.showPipeline && blindCenters[entry.voice]) {
      pushFlow(voxels, blindCenters[entry.voice], synthesisCenters[entry.voice], voice?.palette.distilled ?? "#8A8678", 4);
    }
  });

  sectionLayout.forEach((layout, sectionIndex) => {
    const ballot = data.ballots.find((item) => item.section === layout.key);
    if (!ballot) return;

    candidateCenters[layout.key] = {};

    ballot.candidates.forEach((candidate, candidateIndex) => {
      const candidateWords = words(candidate.text);
      const width = Math.max(3, layout.width - 2);
      const height = scale(candidateWords, 20, 280, 3, 7);
      const x = layout.startX + 1;
      const z = PANEL_Z_BASE + CANDIDATE_Z_STACK[candidateIndex];
      const palette = voiceMap[candidate.voice]?.palette;

      pushLatticePanel(voxels, voiceMap, {
        x,
        y: STAGE_Y.candidates,
        z,
        width,
        height,
        sourceVoices: [candidate.voice],
        seed: sectionIndex * 307 + candidateIndex * 19,
        frameColor: palette?.accent,
      });

      const center = panelCenter(x, STAGE_Y.candidates, z, width, height);
      candidateCenters[layout.key][candidate.voice] = center;

      if (options.showFlows && options.showPipeline && synthesisCenters[candidate.voice]) {
        pushFlow(voxels, synthesisCenters[candidate.voice], center, palette?.distilled ?? "#8A8678", 3);
      }
    });
  });

  const contributionCounts: Record<string, number> = {};
  let totalFinalCells = 0;

  sectionLayout.forEach((layout, sectionIndex) => {
    const section = data.sections[layout.key];
    const winnerVoice = section.selectedSynthesis?.voice;
    const winnerPalette = winnerVoice ? voiceMap[winnerVoice]?.palette : undefined;

    const winnerHeight = scale(words(section.finalText), 60, 260, 6, 12);
    pushLatticePanel(voxels, voiceMap, {
      x: layout.startX,
      y: STAGE_Y.winners,
      z: PANEL_Z_BASE + 1,
      width: layout.width,
      height: winnerHeight,
      sourceVoices: winnerVoice ? [winnerVoice] : section.sourceVoices.map((item) => item.voice),
      seed: sectionIndex * 347 + 23,
      frameColor: winnerPalette?.accent,
    });
    winnerCenters[layout.key] = panelCenter(layout.startX, STAGE_Y.winners, PANEL_Z_BASE + 1, layout.width, winnerHeight);

    if (options.showFlows && options.showPipeline) {
      const sectionCandidates = candidateCenters[layout.key] ?? {};
      Object.entries(sectionCandidates).forEach(([voiceId, center]) => {
        const color = voiceMap[voiceId]?.palette.distilled ?? "#8A8678";
        pushFlow(voxels, center, winnerCenters[layout.key], color, 3);
      });
    }

    const finalHeight = scale(words(section.finalText), 60, 260, 8, 16);
    const sourceVoices = section.sourceVoices.map((item) => item.voice);

    pushLatticePanel(voxels, voiceMap, {
      x: layout.startX,
      y: STAGE_Y.final,
      z: PANEL_Z_BASE,
      width: layout.width,
      height: finalHeight,
      sourceVoices,
      seed: sectionIndex * 383 + 29,
      frameColor: winnerPalette?.accent,
    });
    finalCenters[layout.key] = panelCenter(layout.startX, STAGE_Y.final, PANEL_Z_BASE, layout.width, finalHeight);

    sourceVoices.forEach((voiceId) => {
      contributionCounts[voiceId] = (contributionCounts[voiceId] ?? 0) + (layout.width * finalHeight) / sourceVoices.length;
    });
    totalFinalCells += layout.width * finalHeight;

    if (options.showFlows && options.showPipeline) {
      pushFlow(voxels, winnerCenters[layout.key], finalCenters[layout.key], winnerPalette?.distilled ?? "#8A8678", 2);
    }

    if (sectionIndex < sectionLayout.length - 1) {
      for (let gap = 0; gap < SECTION_GAP; gap += 1) {
        const gx = layout.endX + 1 + gap;
        const maxH = finalHeight + 1;
        for (let dz = 0; dz < maxH; dz += 1) {
          pushVoxel(voxels, gx, STAGE_Y.final, PANEL_Z_BASE + dz, "#0E1019");
          pushVoxel(voxels, gx, STAGE_Y.final + 1, PANEL_Z_BASE + dz, "#171A2A");
        }
      }
    }
  });

  if (options.showPipeline && options.showDeadPaths) {
    data.pyramid.levels.forEach((level, index) => {
      if (level.discarded <= 0) return;
      const width = 3;
      const height = scale(level.discarded, 1, 16, 2, 8);
      const x = 88;
      const y = STAGE_Y.drafts - 2 - index * 4;

      pushLatticePanel(voxels, voiceMap, {
        x,
        y,
        z: 2,
        width,
        height,
        sourceVoices: [],
        seed: index * 31,
        frameColor: "#3A3A4A",
      });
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
    rows: Math.max(bounds.x + 3, 94),
    cols: Math.max(bounds.y + 3, 142),
    depth: Math.max(bounds.z + 5, 30),
    contributionByVoice,
  };
}
