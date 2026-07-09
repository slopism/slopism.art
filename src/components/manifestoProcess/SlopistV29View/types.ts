import type { DraftPalette, VoxVoxel } from "../SlopistV25View/sceneCore";

export type V29Voice = {
  voice: string;
  model: string;
  laneX: number;
  laneYOffset: number;
  palette: DraftPalette;
};

export type V29SceneOptions = {
  showPipeline: boolean;
  showFlows: boolean;
  showDeadPaths: boolean;
};

export type V29Scene = {
  voxels: VoxVoxel[];
  rows: number;
  cols: number;
  depth: number;
  contributionByVoice: Record<string, number>;
};
