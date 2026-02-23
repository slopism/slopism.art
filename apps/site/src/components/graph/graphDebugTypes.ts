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
  topologyVolumeDissolve: boolean;
  topologyVolumeCut: boolean;
  chainCutaway: boolean;
  chainSubstitutions: boolean;
  chainTextPins: boolean;
  chainTextWhispers: boolean;
  chainTextFull: boolean;
  areaLabelsMacro: boolean;
  areaLabelsMicro: boolean;
  octreeSectionPoints: boolean;
  octreeSectionEdges: boolean;
  stellarNodes: boolean;
  stellarLinks: boolean;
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
  opacity: number;
  threshold: number;
  noiseScale: number;
  noiseContrast: number;
  dotScale: number;
  dotStrength: number;
  strandScale: number;
  strandStrength: number;
  flowX: number;
  flowY: number;
  flowZ: number;
};

export const DEFAULT_GRAPH_VOLUME_TUNING: GraphVolumeTuning = {
  densityMul: 1.0,
  stepMul: 1.0,
  opacity: 1.0,
  threshold: 0.012,
  noiseScale: 26.0,
  noiseContrast: 1.95,
  dotScale: 142.0,
  dotStrength: 0.62,
  strandScale: 38.0,
  strandStrength: 0.66,
  flowX: 0.005,
  flowY: -0.003,
  flowZ: 0.002,
};
