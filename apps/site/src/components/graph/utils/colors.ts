/** Design tokens as hex values for Three.js materials (no Tailwind inside renderer). */

export const COLORS = {
  bg: 0x0a0a0f,
  cloudTeal: 0x0a1218,
  gold: 0xd4a82a,
  goldDim: 0x9a7a1a,
  edgeTeal: 0x091418,
  nodeTeal: 0x8accc6,
  muted: 0x8a8678,
} as const;

/** Pre-computed linear RGB for chain pulse animation (avoids per-frame hex conversion). */
export const CHAIN_GOLD_RGB = { r: 0.83, g: 0.66, b: 0.16 } as const;
export const CHAIN_DIM_RGB = { r: 0.15, g: 0.1, b: 0.03 } as const;
