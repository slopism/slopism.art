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
