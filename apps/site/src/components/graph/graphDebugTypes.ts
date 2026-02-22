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
