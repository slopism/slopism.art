import type { DraftPalette, VoxVoxel } from "../SlopistV25View/sceneCore";

export type V28Voice = {
  voice: string;
  model: string;
  laneX: number;
  palette: DraftPalette;
};

export type V28SceneOptions = {
  showPipeline: boolean;
  showFlows: boolean;
  showDeadPaths: boolean;
};

export type V28Scene = {
  voxels: VoxVoxel[];
  rows: number;
  cols: number;
  depth: number;
  contributionByVoice: Record<string, number>;
};
