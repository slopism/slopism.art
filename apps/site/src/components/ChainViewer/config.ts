export const DEFAULT_CHAIN_TYPEWRITER_SPEED_MS = 11;
export const MIN_CHAIN_TYPEWRITER_SPEED_MS = 1;
export const MAX_CHAIN_TYPEWRITER_SPEED_MS = 90;

export function normalizeChainTypewriterSpeedMs(value: number | undefined): number {
  if (typeof value !== "number" || Number.isNaN(value) || !Number.isFinite(value)) {
    return DEFAULT_CHAIN_TYPEWRITER_SPEED_MS;
  }
  return Math.min(
    MAX_CHAIN_TYPEWRITER_SPEED_MS,
    Math.max(MIN_CHAIN_TYPEWRITER_SPEED_MS, Math.round(value)),
  );
}
