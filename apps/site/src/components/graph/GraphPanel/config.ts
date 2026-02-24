import type { GraphLayerVisibility } from "../GraphRenderer";

export const TRAVERSAL_INTERVAL = 260;
export const CAMERA_MOVE_THRESHOLD = 1.4;
export const LOADING_DEBOUNCE_MS = 2000;
export const IDLE_DEBOUNCE_MS = 200;
export const LABEL_POLL_MS = 320;
export const TELEMETRY_POLL_MS = 180;
export const MAX_FETCH_PER_TICK = 10;
export const MAX_VISIBLE_CELLS = 140;
export const MAX_CACHE_CELLS = 1200;
export const MAX_RENDER_POSITIONS = 5_000;
export const MAX_ANCHOR_POSITIONS = 1_500;
export const MAX_PERSISTENT_POSITIONS = 1_800;
export const COARSE_PERSIST_LEVEL = 3;
export const MAX_DYNAMIC_POSITIONS = Math.max(
  600,
  MAX_RENDER_POSITIONS - MAX_ANCHOR_POSITIONS - MAX_PERSISTENT_POSITIONS,
);
export const MAX_CONTOUR_POSITIONS = 2_400;
export const OCTREE_SSE_THRESHOLD = 200;

export const DEFAULT_LAYER_VISIBILITY: GraphLayerVisibility = {
  nebula: false,
  chain: true,
  detail: false,
  labels: false,
  nodeTelemetry: false,
  contour: false,
  topologyTexture: false,
  topologyVolume: false,
  topologyVolumeDissolve: false,
  topologyVolumeCut: false,
  chainCutaway: false,
  chainSubstitutions: false,
  chainTextPins: false,
  chainTextWhispers: false,
  chainTextFull: false,
  areaLabelsMacro: true,
  areaLabelsMicro: true,
  octreeSectionPoints: false,
  octreeSectionEdges: false,
  stellarNodes: true,
  stellarLinks: true,
};

export type GraphDebugWindow = Window & {
  __graphDebug?: {
    applyViewToken: (token: string) => boolean;
  };
};
