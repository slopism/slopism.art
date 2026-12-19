import type {
  PolyAmbientLight,
  PolyDirectionalLight,
  PolyPointLight,
  PolySceneHandle,
  Polygon,
  Vec3,
} from "@layoutit/polycss";
import type { Artwork } from "@/lib/gallery";

export type RoomPalette = {
  wall: string;
  seams: string;
  baseboard: string;
  floor: string;
};

export interface CostumeOpening {
  /** World-space center of the upright live artwork surface (faces +X). */
  cx: number;
  cy: number;
  cz: number;
  /** Width along world Y (in world units; 1 unit = 50 CSS px). */
  width: number;
  /** Height along world Z (in world units). */
  height: number;
  /** Surface finish preset in DiffusionScreen. */
  surface: "crt" | "canvas" | "vocal" | "led" | "film" | "mirror";
  /** Optional custom RGB floor tint [r, g, b] for the convergence denoising phase. */
  noiseFloorRgb?: [number, number, number];
  /** Skip the static surface glass tint once the live embed reveals. */
  hideOverlayWhenLive?: boolean;
  /** Optional subtle border radius in px (0 for canvas/alcove). */
  borderRadiusPx?: number;
  /** Initial scroll in the scaled page viewport, in unscaled CSS pixels. */
  pageOffsetY?: number;
}

export interface CostumeSignOverlay {
  text: string;
  cx: number;
  cy: number;
  cz: number;
  width: number;
  height: number;
  variant: "on-air";
}

export interface CostumeEmbeddedMark {
  cx: number;
  cy: number;
  cz: number;
  width: number;
  height: number;
  /** CSS ink color stamped flush into the physical 3D surface. */
  color: string;
  /** Optional subtle deboss/emboss text shadow. */
  textShadow?: string;
}

export interface CostumeReplayHotspot {
  cx: number;
  cy: number;
  cz: number;
  width: number;
  height: number;
  ariaLabel: string;
}

export interface CostumeInteractivePart {
  id: string;
  plateIndex: number;
  label: string;
  ariaLabel: string;
  polygons: Polygon[];
  /** World-space translation offset [dx, dy, dz] when this part is active (open). */
  activeOffset: Vec3;
  /** Subtle world-space peek offset [dx, dy, dz] when hovered while closed. */
  hoverOffset?: Vec3;
  /** Clickable 3D front face hotspot (translates smoothly with the part). */
  hitFace: {
    cx: number;
    cy: number;
    cz: number;
    width: number;
    height: number;
  };
  /** Small accession label centered on the part face (translates smoothly with the part). */
  badge?: {
    cx: number;
    cy: number;
    cz: number;
    width: number;
    height: number;
    text: string;
  };
}

export interface PolyCostumeSpec {
  id: string;
  mountLabel: string;
  orbitCue: string;
  roomPalette: RoomPalette;
  polygons: Polygon[];
  /** Detail layers that follow this frame's camera. */
  mountDetails?: (host: HTMLElement, scene: PolySceneHandle, artwork: Artwork) => {
    resize: (width: number, height: number) => void;
    paint: (scene: PolySceneHandle) => void;
    destroy: () => void;
  };
  /** Optional interactive sub-meshes (e.g. pull-out flat-file drawers) that animate in 3D when tapped. */
  interactiveParts?: CostumeInteractivePart[];
  opening: CostumeOpening;
  signOverlay?: CostumeSignOverlay;
  /** Subtle maker's stamp embedded directly into the 3D physical object. */
  makerMark: CostumeEmbeddedMark;
  /** Clickable physical prop in the 3D scene that replays noise-to-signal convergence. */
  replayHotspot: CostumeReplayHotspot;
  /** Camera framing parameters. */
  camera: {
    rotX: number;
    rotY: number;
    target: Vec3;
    perspective: number;
    /** World span used to compute responsive zoom cleanly across viewports. */
    fitWidth: number;
    fitHeight: number;
    minZoom?: number;
    /** Clamp range around default camera angles. */
    minRotY: number;
    maxRotY: number;
    minRotX: number;
    maxRotX: number;
  };
  /** World-space directional light (converted to PolyCSS CSS space at mount). */
  directionalLight: {
    direction: Vec3;
    color: string;
    intensity: number;
  };
  pointLights: PolyPointLight[];
  ambientLight: PolyAmbientLight;
  showFloorShadow: boolean;
}
