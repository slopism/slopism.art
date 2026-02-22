export type GraphTelemetry = {
  camera: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  look: { x: number; y: number; z: number };
  distance: number;
  zoomLevel: number;
  fov: number;
  azimuth: number;
  polar: number;
  autoRotate: boolean;
};

export type GraphLayerVisibility = {
  nebula: boolean;
  chain: boolean;
  detail: boolean;
  labels: boolean;
  nodeTelemetry: boolean;
  contour: boolean;
  topologyTexture: boolean;
  topologyVolume: boolean;
};

export type GraphVolumeLighting = {
  enabled: boolean;
  ambient: number;
  key: number;
  rim: number;
  spec: number;
};

export const DEFAULT_GRAPH_VOLUME_LIGHTING: GraphVolumeLighting = {
  enabled: true,
  ambient: 0.76,
  key: 0.46,
  rim: 0.07,
  spec: 1.0,
};

export type GraphVolumeTuning = {
  densityMul: number;
  stepMul: number;
  threshold: number;
  noiseContrast: number;
  dotStrength: number;
  strandStrength: number;
};

export const DEFAULT_GRAPH_VOLUME_TUNING: GraphVolumeTuning = {
  densityMul: 1.0,
  stepMul: 1.0,
  threshold: 0.012,
  noiseContrast: 1.95,
  dotStrength: 0.62,
  strandStrength: 0.66,
};
