import type { DraftPalette, VoxVoxel } from "../SlopistV25View/sceneCore";

export type V30Voice = {
  voice: string;
  model: string;
  orbitIndex: number;
  palette: DraftPalette;
};

export type V30SceneOptions = {
  showPipeline: boolean;
  showFlows: boolean;
  showDeadPaths: boolean;
};

export type V30Scene = {
  voxels: VoxVoxel[];
  rows: number;
  cols: number;
  depth: number;
  contributionByVoice: Record<string, number>;
};
