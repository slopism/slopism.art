import type { DraftPalette, VoxVoxel } from "../SlopistV25View/sceneCore";

export type V32Voice = {
  voice: string;
  model: string;
  orbitIndex: number;
  palette: DraftPalette;
};

export type V32SceneOptions = {
  showPipeline: boolean;
  showFlows: boolean;
  showDeadPaths: boolean;
  showStageRings: boolean;
};

export type V32Scene = {
  voxels: VoxVoxel[];
  rows: number;
  cols: number;
  depth: number;
  contributionByVoice: Record<string, number>;
};
