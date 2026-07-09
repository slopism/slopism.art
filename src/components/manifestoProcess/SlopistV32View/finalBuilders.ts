import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { pushVoxel } from "../SlopistV25View/sceneCore";
import type { VoxVoxel } from "../SlopistV25View/sceneCore";
import {
  CANDIDATE_Z_STACK,
  PANEL_Z_BASE,
  panelCenter,
  pushBurrowChamber,
  pushLatticePanel,
  pushThread,
  scale,
  SECTION_GAP,
  STAGE_LEVEL,
  words,
} from "./geometry";
import type { SectionLayout } from "./geometry";
import type { V32SceneOptions, V32Voice } from "./types";
import type { CenterStore, StageHubs } from "./pipelineBuilders";

export function buildVotingAndFinal({
  data,
  voiceMap,
  voxels,
  options,
  centers,
  sectionLayout,
}: {
  data: ManifestoProcessData;
  voiceMap: Record<string, V32Voice>;
  voxels: VoxVoxel[];
  options: V32SceneOptions;
  centers: CenterStore;
  sectionLayout: SectionLayout[];
}) {
  sectionLayout.forEach((layout, sectionIndex) => {
    const ballot = data.ballots.find((item) => item.section === layout.key);
    if (!ballot) return;

    centers.candidates[layout.key] = {};

    ballot.candidates.forEach((candidate, candidateIndex) => {
      const candidateWords = words(candidate.text);
      const width = Math.max(3, layout.width - 2);
      const height = scale(candidateWords, 20, 280, 3, 7);
      const x = layout.startX + 1;
      const z = PANEL_Z_BASE + CANDIDATE_Z_STACK[candidateIndex];
      const palette = voiceMap[candidate.voice]?.palette;

      pushLatticePanel(voxels, voiceMap, {
        x,
        y: STAGE_LEVEL.candidates,
        z,
        width,
        height,
        sourceVoices: [candidate.voice],
        seed: sectionIndex * 349 + candidateIndex * 23,
        frameColor: palette?.accent,
      });

      const center = panelCenter(x, STAGE_LEVEL.candidates, z, width, height);
      centers.candidates[layout.key][candidate.voice] = center;
      pushBurrowChamber(voxels, center, palette?.noise ?? "#2A2E3F", sectionIndex * 43 + candidateIndex, 2);

      if (options.showPipeline && options.showFlows && centers.synthesis[candidate.voice]) {
        pushThread(voxels, centers.synthesis[candidate.voice], center, palette?.distilled ?? "#8A8678", 3, 0.6);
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
      y: STAGE_LEVEL.winners,
      z: PANEL_Z_BASE + 1,
      width: layout.width,
      height: winnerHeight,
      sourceVoices: winnerVoice ? [winnerVoice] : section.sourceVoices.map((item) => item.voice),
      seed: sectionIndex * 373 + 47,
      frameColor: winnerPalette?.accent,
    });

    centers.winners[layout.key] = panelCenter(layout.startX, STAGE_LEVEL.winners, PANEL_Z_BASE + 1, layout.width, winnerHeight);
    pushBurrowChamber(
      voxels,
      centers.winners[layout.key],
      winnerPalette?.noise ?? "#2A2E3F",
      sectionIndex * 59 + 17,
      3,
    );

    if (options.showPipeline && options.showFlows) {
      const sectionCandidates = centers.candidates[layout.key] ?? {};
      Object.entries(sectionCandidates).forEach(([voiceId, center]) => {
        const color = voiceMap[voiceId]?.palette.distilled ?? "#8A8678";
        pushThread(voxels, center, centers.winners[layout.key], color, 3, 0.5);
      });
    }

    const finalHeight = scale(words(section.finalText), 60, 260, 9, 17);
    const sourceVoices = section.sourceVoices.map((item) => item.voice);

    pushLatticePanel(voxels, voiceMap, {
      x: layout.startX,
      y: STAGE_LEVEL.final,
      z: PANEL_Z_BASE,
      width: layout.width,
      height: finalHeight,
      sourceVoices,
      seed: sectionIndex * 397 + 53,
      frameColor: winnerPalette?.accent,
    });

    centers.final[layout.key] = panelCenter(layout.startX, STAGE_LEVEL.final, PANEL_Z_BASE, layout.width, finalHeight);
    pushBurrowChamber(
      voxels,
      centers.final[layout.key],
      winnerPalette?.noise ?? "#24293B",
      sectionIndex * 71 + 9,
      2,
    );

    const markerHeight = 2 + (sectionIndex % 3);
    for (let marker = 0; marker < markerHeight; marker += 1) {
      pushVoxel(
        voxels,
        centers.final[layout.key].x,
        STAGE_LEVEL.final + 1,
        PANEL_Z_BASE + finalHeight + marker,
        winnerPalette?.accent ?? "#D4A82A",
      );
    }

    sourceVoices.forEach((voiceId) => {
      contributionCounts[voiceId] = (contributionCounts[voiceId] ?? 0) + (layout.width * finalHeight) / sourceVoices.length;
    });
    totalFinalCells += layout.width * finalHeight;

    if (options.showPipeline && options.showFlows) {
      pushThread(voxels, centers.winners[layout.key], centers.final[layout.key], winnerPalette?.distilled ?? "#8A8678", 2, 0.3, 7);
    }

    if (sectionIndex < sectionLayout.length - 1) {
      for (let gap = 0; gap < SECTION_GAP; gap += 1) {
        const gapX = layout.endX + 1 + gap;
        const gapHeight = finalHeight + 1;
        for (let dz = 0; dz < gapHeight; dz += 1) {
          pushVoxel(voxels, gapX, STAGE_LEVEL.final, PANEL_Z_BASE + dz, "#0D101A");
          pushVoxel(voxels, gapX, STAGE_LEVEL.final + 1, PANEL_Z_BASE + dz, "#161A2A");
        }
      }
    }
  });

  return { contributionCounts, totalFinalCells };
}

export function buildDeadPathArchive({
  data,
  voiceMap,
  voxels,
  options,
  stageHubs,
}: {
  data: ManifestoProcessData;
  voiceMap: Record<string, V32Voice>;
  voxels: VoxVoxel[];
  options: V32SceneOptions;
  stageHubs: StageHubs;
}) {
  if (!options.showPipeline || !options.showDeadPaths) return;

  data.pyramid.levels.forEach((level, index) => {
    if (level.discarded <= 0) return;

    const x = 92 + (index % 3) * 4;
    const y = STAGE_LEVEL.drafts - index * 5;
    const height = scale(level.discarded, 1, 16, 2, 8);

    pushLatticePanel(voxels, voiceMap, {
      x,
      y,
      z: 2,
      width: 3,
      height,
      sourceVoices: [],
      seed: index * 67,
      frameColor: "#3A3C4A",
    });

    if (options.showFlows) {
      const graveCenter = panelCenter(x, y, 2, 3, height);
      pushBurrowChamber(voxels, graveCenter, "#2A2D3B", index * 89 + 21, 3);
      pushThread(voxels, stageHubs.modelFinals, graveCenter, "#2B2D3C", 4, 0.7, 8);
    }
  });
}
