import type { ManifestoProcessData } from "@/lib/manifesto-process";
import {
  allocateIntegerWidths,
  DISTILLED_Y,
  DRAFT_Y,
  FINAL_COLS,
  FINAL_ROWS,
  FINAL_X,
  FINAL_Y,
  FINAL_Z_BASE,
  HUB_OFFSETS,
  HUB_Y,
  LANE_START_X,
  LANE_STEP_X,
  plateCenter,
  pushBridge,
  pushPlate,
  pushVoxel,
  RESEARCH_Y,
  resolvePalette,
  SOURCE_MARKERS,
  wordsToGrid,
  researchHeight,
  normalizeModel,
} from "./sceneCore";
import type { DraftPalette, Point3, VoxVoxel } from "./sceneCore";

export type VoiceLayer = {
  voice: string;
  model: string;
  laneX: number;
  palette: DraftPalette;
};

export type LatticeOptions = {
  showResearch: boolean;
  showDrafts: boolean;
  showDistilled: boolean;
  showFlows: boolean;
  showDeliberation: boolean;
  showDeadPaths: boolean;
};

export type LatticeScene = {
  voxels: VoxVoxel[];
  rows: number;
  cols: number;
  depth: number;
  contributionByVoice: Record<string, number>;
};

function buildFinalLattice(
  voxels: VoxVoxel[],
  data: ManifestoProcessData,
  voices: VoiceLayer[],
  sectionHubs: Record<string, Point3>,
  options: LatticeOptions,
): Record<string, number> {
  const voiceMap = Object.fromEntries(voices.map((voice) => [voice.voice, voice]));
  const sectionGap = 1;
  const sectionCount = data.sectionOrder.length;
  const widthBudget = Math.max(sectionCount, FINAL_COLS - sectionGap * Math.max(0, sectionCount - 1));

  const sectionWeights = data.sectionOrder.map((sectionKey) => {
    const section = data.sections[sectionKey];
    return section.finalText.split(/\s+/).filter(Boolean).length;
  });

  const sectionWidths = allocateIntegerWidths(widthBudget, sectionWeights).map((value) => Math.max(1, value));

  const countsByVoice: Record<string, number> = {};
  let totalCells = 0;
  let cursorX = FINAL_X;

  data.sectionOrder.forEach((sectionKey, sectionIndex) => {
    const section = data.sections[sectionKey];
    const width = sectionWidths[sectionIndex] ?? 1;
    const startX = cursorX;
    const endX = startX + width - 1;
    const winnerVoice = section.selectedSynthesis?.voice ?? section.sourceVoices[0]?.voice;
    const winnerPalette = winnerVoice ? voiceMap[winnerVoice]?.palette : null;
    const frameColor = winnerPalette?.accent ?? "#D4A82A";
    const topZ = FINAL_Z_BASE + FINAL_ROWS - 1;

    for (let dx = 0; dx < width; dx += 1) {
      for (let dz = 0; dz < FINAL_ROWS; dz += 1) {
        const source = section.sourceVoices[(dx * 5 + dz * 7 + sectionIndex * 3) % section.sourceVoices.length];
        const sourcePalette = source ? voiceMap[source.voice]?.palette : null;
        const color = sourcePalette?.distilled ?? "#8A8678";

        // Front face: final manifesto as a model-proportional NxM wall.
        pushVoxel(voxels, startX + dx, FINAL_Y, FINAL_Z_BASE + dz, color);

        if ((dx + dz + sectionIndex) % 9 === 0 && winnerPalette) {
          pushVoxel(voxels, startX + dx, FINAL_Y + 1, FINAL_Z_BASE + dz, winnerPalette.accent);
        }

        if (source?.voice) {
          countsByVoice[source.voice] = (countsByVoice[source.voice] ?? 0) + 1;
        }
        totalCells += 1;
      }
    }

    for (let dz = 0; dz < FINAL_ROWS; dz += 1) {
      pushVoxel(voxels, startX, FINAL_Y + 1, FINAL_Z_BASE + dz, frameColor);
      pushVoxel(voxels, endX, FINAL_Y + 1, FINAL_Z_BASE + dz, frameColor);
    }
    for (let dx = 0; dx < width; dx += 1) {
      pushVoxel(voxels, startX + dx, FINAL_Y + 1, topZ, frameColor);
    }

    const anchor = {
      x: startX + Math.max(1, Math.floor(width / 2)),
      y: FINAL_Y + 2,
      z: FINAL_Z_BASE + Math.floor(FINAL_ROWS / 2),
    };

    pushVoxel(voxels, anchor.x, anchor.y, anchor.z, winnerPalette?.accent ?? "#F2E2A2");

    section.sourceVoices.slice(0, SOURCE_MARKERS.length).forEach((source, sourceIndex) => {
      const marker = SOURCE_MARKERS[sourceIndex];
      const palette = voiceMap[source.voice]?.palette;
      pushVoxel(voxels, anchor.x + marker[0], anchor.y, anchor.z + marker[1], palette?.distilled ?? "#8A8678");
    });

    if (options.showFlows && options.showDeliberation && sectionHubs[sectionKey]) {
      pushBridge(voxels, sectionHubs[sectionKey], anchor, winnerPalette?.distilled ?? "#8A8678", 3);
    }

    cursorX += width;
    if (sectionIndex < sectionCount - 1) {
      for (let gapX = 0; gapX < sectionGap; gapX += 1) {
        for (let dz = 0; dz < FINAL_ROWS; dz += 1) {
          pushVoxel(voxels, cursorX + gapX, FINAL_Y, FINAL_Z_BASE + dz, "#0D0E16");
          pushVoxel(voxels, cursorX + gapX, FINAL_Y + 1, FINAL_Z_BASE + dz, "#171827");
        }
      }
      cursorX += sectionGap;
    }
  });

  const normalizer = totalCells || 1;
  return Object.fromEntries(
    voices.map((voice) => [voice.voice, (countsByVoice[voice.voice] ?? 0) / normalizer]),
  );
}

export function buildVoiceLayers(data: ManifestoProcessData): VoiceLayer[] {
  return data.phases.drafts.perModel.map((entry, index) => {
    const voice = data.voices.find((item) => item.model === entry.model)?.id ?? entry.modelId;
    return {
      voice,
      model: entry.model,
      laneX: LANE_START_X + index * LANE_STEP_X,
      palette: resolvePalette(entry.model),
    };
  });
}

export function buildLatticeScene(
  data: ManifestoProcessData,
  voices: VoiceLayer[],
  options: LatticeOptions,
): LatticeScene {
  const voxels: VoxVoxel[] = [];
  const distilledCenters: Record<string, Point3> = {};
  const sectionHubs: Record<string, Point3> = {};

  data.phases.drafts.perModel.forEach((entry, modelIndex) => {
    const voice = voices[modelIndex];
    const research = data.phases.research.analyses.find(
      (analysis) => normalizeModel(analysis.model) === normalizeModel(entry.model),
    );

    const draftCenters: Point3[] = [];
    const researchTop: Point3 = {
      x: voice.laneX + 1,
      y: RESEARCH_Y + 1,
      z: 2,
    };

    if (options.showResearch) {
      const height = researchHeight(research?.words ?? 0);
      for (let z = 2; z < 2 + height; z += 1) {
        pushVoxel(voxels, voice.laneX, RESEARCH_Y, z, voice.palette.draft[0]);
        pushVoxel(voxels, voice.laneX + 1, RESEARCH_Y, z, voice.palette.draft[1]);
        pushVoxel(voxels, voice.laneX, RESEARCH_Y + 1, z, voice.palette.draft[1]);
        pushVoxel(voxels, voice.laneX + 1, RESEARCH_Y + 1, z, voice.palette.draft[2]);
      }
      researchTop.z = 2 + height;
      pushVoxel(
        voxels,
        researchTop.x,
        researchTop.y,
        researchTop.z,
        voice.palette.accent,
        undefined,
        undefined,
        voice.palette.icon,
      );
    }

    if (options.showDrafts) {
      entry.drafts.forEach((draft, draftIndex) => {
        const dims = wordsToGrid(draft.words);
        const x = voice.laneX;
        const y = DRAFT_Y[draftIndex];
        const z = 4 + draftIndex * 3;

        pushPlate(
          voxels,
          x,
          y,
          z,
          dims.cols,
          dims.rows,
          voice.palette.draft[draftIndex],
          voice.palette.accent,
          voice.palette.noise,
          modelIndex * 97 + draftIndex * 17,
        );

        draftCenters.push(plateCenter(x, y, dims.cols, dims.rows, z + 1));

        if (options.showDeadPaths && draftIndex >= 1) {
          const tombY = DRAFT_Y[draftIndex] + dims.rows + 1;
          pushVoxel(voxels, x + 1, tombY, 2, "#3A3844");
          pushVoxel(voxels, x + 2, tombY, 2, "#3A3844");
        }
      });
    }

    if (options.showDistilled) {
      const dims = wordsToGrid(entry.final.words);
      const distillX = voice.laneX + 1;
      const distillY = DISTILLED_Y;

      pushPlate(
        voxels,
        distillX,
        distillY,
        12,
        dims.cols,
        dims.rows,
        voice.palette.distilled,
        voice.palette.accent,
        voice.palette.noise,
        modelIndex * 53,
      );

      const center = plateCenter(distillX, distillY, dims.cols, dims.rows, 13);
      distilledCenters[voice.voice] = center;
      pushVoxel(voxels, center.x, center.y, center.z + 1, voice.palette.accent, undefined, undefined, voice.palette.icon);

      if (options.showFlows && options.showDrafts) {
        draftCenters.forEach((draftCenter) => {
          pushBridge(voxels, draftCenter, center, voice.palette.distilled, 3);
        });
      }
    }

    if (options.showFlows && options.showResearch && options.showDrafts) {
      draftCenters.forEach((draftCenter) => {
        pushBridge(voxels, researchTop, draftCenter, voice.palette.draft[1], 2);
      });
    }
  });

  if (options.showDeliberation) {
    data.ballots.forEach((ballot, sectionIndex) => {
      const hub = {
        x: 20 + (sectionIndex % 4) * 10,
        y: HUB_Y + Math.floor(sectionIndex / 4) * 8,
        z: 11,
      };
      sectionHubs[ballot.section] = hub;

      const sortedCandidates = [...ballot.candidates].sort((a, b) => b.totalPoints - a.totalPoints);
      sortedCandidates.forEach((candidate, candidateIndex) => {
        const layer = voices.find((voice) => voice.voice === candidate.voice);
        const color = layer?.palette.distilled ?? "#8A8678";
        const offset = HUB_OFFSETS[candidateIndex] ?? HUB_OFFSETS[0];
        const height = Math.max(1, Math.min(5, Math.ceil(candidate.totalPoints / 7)));

        for (let h = 0; h < height; h += 1) {
          pushVoxel(voxels, hub.x + offset[0], hub.y + offset[1], hub.z + h, color);
        }

        if (options.showFlows && layer && distilledCenters[candidate.voice]) {
          const target = { x: hub.x + offset[0], y: hub.y + offset[1], z: hub.z + height };
          pushBridge(voxels, distilledCenters[candidate.voice], target, color, 4);
        }
      });

      const winnerLayer = voices.find((voice) => voice.voice === ballot.winner.voice);
      pushVoxel(voxels, hub.x, hub.y, hub.z + 4, winnerLayer?.palette.accent ?? "#FFFFFF");
    });
  }

  const contributionByVoice = buildFinalLattice(voxels, data, voices, sectionHubs, options);

  if (options.showDeadPaths) {
    const trenchY = RESEARCH_Y + 8;
    data.pyramid.levels.forEach((level, index) => {
      if (level.discarded <= 0) return;

      const width = Math.max(1, Math.min(4, Math.ceil(level.discarded / 10)));
      const height = Math.max(1, Math.min(5, Math.ceil(level.discarded / 12)));
      for (let dx = 0; dx < width; dx += 1) {
        for (let dy = 0; dy < 3; dy += 1) {
          for (let z = 0; z < height; z += 1) {
            if ((dx + dy + z) % 2 !== 0) continue;
            pushVoxel(voxels, 10 + index * 4 + dx, trenchY + dy, z + 1, "#3A3844");
          }
        }
      }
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

  return {
    voxels,
    rows: Math.max(bounds.x + 3, 36),
    cols: Math.max(bounds.y + 3, 36),
    depth: Math.max(bounds.z + 4, 20),
    contributionByVoice,
  };
}
