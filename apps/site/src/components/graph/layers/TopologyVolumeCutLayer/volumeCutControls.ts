import type { LayerControlDefinition } from "../../controls/layerControls";

export const CONTROL_PANEL_ID = "topologyVolumeCut";

export type CutControls = {
  enabled: boolean;
  radius: number;
  taper: number;
  wedgeDeg: number;
  wedgeSoftness: number;
  strength: number;
  wallThickness: number;
  wallBoost: number;
};

export type SelectionControls = {
  radiusMul: number;
  wallMul: number;
  frontBias: number;
};

export type VolumeCutSelectionSettings = {
  enabled: boolean;
  radius: number;
  wallThickness: number;
  wedgeCos: number;
  taper: number;
  frontBias: number;
};

export const DEFAULT_CUT_CONTROLS: CutControls = {
  enabled: true,
  radius: 0.064,
  taper: 0.7,
  wedgeDeg: 128,
  wedgeSoftness: 0.08,
  strength: 1.0,
  wallThickness: 0.022,
  wallBoost: 0.92,
};

export const DEFAULT_SELECTION_CONTROLS: SelectionControls = {
  radiusMul: 1.2,
  wallMul: 1.7,
  frontBias: -1,
};

export const CONTROL_SCHEMA: LayerControlDefinition[] = [
  { id: "enabled", label: "lit", kind: "toggle" },
  { id: "opacity", label: "op", kind: "slider", min: 0, max: 1, step: 0.01 },
  { id: "densityMul", label: "den", kind: "slider", min: 0.3, max: 2.5, step: 0.01 },
  { id: "stepMul", label: "step", kind: "slider", min: 0.5, max: 1.6, step: 0.01 },
  { id: "cutEnabled", label: "cOn", kind: "toggle" },
  { id: "cutRadius", label: "cRad", kind: "slider", min: 0.008, max: 0.2, step: 0.001 },
  { id: "cutTaper", label: "cTap", kind: "slider", min: 0.2, max: 1.2, step: 0.01 },
  { id: "cutWedgeDeg", label: "cAng", kind: "slider", min: 18, max: 150, step: 1 },
  { id: "cutWedgeSoftness", label: "cSft", kind: "slider", min: 0.01, max: 0.25, step: 0.005 },
  { id: "cutStrength", label: "cStr", kind: "slider", min: 0, max: 1, step: 0.01 },
  { id: "cutWallThickness", label: "wThk", kind: "slider", min: 0.004, max: 0.08, step: 0.001 },
  { id: "cutWallBoost", label: "wLit", kind: "slider", min: 0, max: 1.5, step: 0.01 },
  { id: "sampleRadiusMul", label: "sRad", kind: "slider", min: 0.4, max: 3, step: 0.01 },
  { id: "sampleWallMul", label: "sWal", kind: "slider", min: 0.4, max: 4, step: 0.01 },
  { id: "sampleFrontBias", label: "sFrt", kind: "slider", min: -1, max: 1, step: 0.01 },
];
