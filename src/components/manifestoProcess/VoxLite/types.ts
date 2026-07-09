import type { ReactNode } from "react";

export type VoxProjection = "cubic" | "dimetric";
export type VoxMergeMode = false | "2d" | "3d";

export type VoxVoxel = {
  x: number;
  y: number;
  z: number;
  color: string;
  shape?: "ramp" | "wedge" | "spike";
  rot?: number;
  texture?: string;
  opacity?: number;
};

export type VoxCameraProps = {
  children: ReactNode;
  interactive?: boolean;
  zoom?: number;
  rotX?: number;
  rotY?: number;
  pan?: number;
  tilt?: number;
  perspective?: number;
};

export type VoxSceneProps = {
  voxels?: VoxVoxel[];
  rows?: number;
  cols?: number;
  depth?: number;
  showFloor?: boolean;
  showWalls?: boolean;
  projection?: VoxProjection;
  mergeVoxels?: VoxMergeMode;
  className?: string;
};
