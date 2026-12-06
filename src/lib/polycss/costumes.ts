import { FRAME_BUILDERS } from "./frames/registry.generated";
import type { PolyCostumeSpec } from "./types";

export type {
  CostumeEmbeddedMark,
  CostumeInteractivePart,
  CostumeOpening,
  CostumeReplayHotspot,
  CostumeSignOverlay,
  PolyCostumeSpec,
  RoomPalette,
} from "./types";

const COSTUME_CACHE: Record<string, PolyCostumeSpec> = {};

export function hasPolyCostume(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(FRAME_BUILDERS, id);
}

export function getPolyCostume(id: string): PolyCostumeSpec {
  const existing = COSTUME_CACHE[id];
  if (existing) return existing;

  const builder = FRAME_BUILDERS[id];
  if (!builder) {
    throw new Error(`Unknown PolyCSS costume "${id}". Add src/lib/polycss/frames/${id}.ts and run compile:frames.`);
  }

  const built = builder();
  COSTUME_CACHE[id] = built;
  return built;
}
