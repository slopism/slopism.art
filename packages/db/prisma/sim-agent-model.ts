import { createRng, sampleUniqueItems, type SimAgent } from "./sim-support";

export type SimWriteAction = "append" | "prepend" | "splice";

export type SimAgentProfile = {
  id: string;
  displayName: string;
  archetype: string;
  motifs: string[];
  queryTerms: string[];
  patience: number;
  searchBias: number;
  secondaryRandomBias: number;
  localBias: number;
  noveltyBias: number;
  forkBias: number;
  loopBias: number;
  noise: number;
  actionWeights: Record<SimWriteAction, number>;
};

type ArchetypeTemplate = Omit<SimAgentProfile, "id" | "displayName" | "motifs" | "queryTerms">;

const MOTIF_FAMILIES = [
  ["archive", "catalog", "ledger", "margin", "errata", "footnote", "appendix", "index"],
  ["ash", "ember", "char", "soot", "cinder", "furnace", "kiln", "smoke"],
  ["braid", "thread", "loom", "weave", "splice", "seam", "fray", "knot"],
  ["signal", "noise", "carrier", "static", "pulse", "voltage", "echo", "interference"],
  ["mirror", "afterimage", "prism", "halo", "glint", "reflection", "ghost", "shadow"],
  ["wound", "scar", "suture", "bruise", "ligature", "fracture", "tendon", "skin"],
  ["cadavre", "exquis", "nouveau", "oracle", "ritual", "mask", "vin", "surreal"],
  ["orbit", "drift", "comet", "weather", "lunar", "equinox", "horizon", "tide"],
  ["residue", "grain", "dust", "rust", "patina", "trace", "sediment", "mold"],
  ["selection", "curator", "reject", "affirm", "jury", "sort", "filter", "ballot"],
  ["memory", "recursion", "loop", "recall", "repeat", "return", "remnant", "echoic"],
  ["bridge", "hinge", "threshold", "portal", "corridor", "scaffold", "latch", "span"],
];

const MOTIF_WORDS = [...new Set(MOTIF_FAMILIES.flat())];

const CONNECTORS = [
  "and yet",
  "but only if",
  "so that",
  "as if",
  "until",
  "meanwhile",
];

const ARCHETYPES: ArchetypeTemplate[] = [
  {
    archetype: "threader",
    patience: 0.62,
    searchBias: 0.86,
    secondaryRandomBias: 0.15,
    localBias: 0.88,
    noveltyBias: 0.28,
    forkBias: 0.18,
    loopBias: 0.08,
    noise: 0.24,
    actionWeights: { append: 0.56, prepend: 0.24, splice: 0.2 },
  },
  {
    archetype: "braider",
    patience: 0.4,
    searchBias: 0.62,
    secondaryRandomBias: 0.34,
    localBias: 0.55,
    noveltyBias: 0.42,
    forkBias: 0.1,
    loopBias: 0.2,
    noise: 0.34,
    actionWeights: { append: 0.24, prepend: 0.18, splice: 0.58 },
  },
  {
    archetype: "bridge-hunter",
    patience: 0.18,
    searchBias: 0.28,
    secondaryRandomBias: 0.78,
    localBias: 0.18,
    noveltyBias: 0.68,
    forkBias: 0.05,
    loopBias: 0.2,
    noise: 0.44,
    actionWeights: { append: 0.16, prepend: 0.1, splice: 0.74 },
  },
  {
    archetype: "forker",
    patience: 0.58,
    searchBias: 0.78,
    secondaryRandomBias: 0.18,
    localBias: 0.74,
    noveltyBias: 0.24,
    forkBias: 0.62,
    loopBias: 0.06,
    noise: 0.22,
    actionWeights: { append: 0.52, prepend: 0.22, splice: 0.26 },
  },
  {
    archetype: "looper",
    patience: 0.36,
    searchBias: 0.54,
    secondaryRandomBias: 0.52,
    localBias: 0.46,
    noveltyBias: 0.38,
    forkBias: 0.08,
    loopBias: 0.64,
    noise: 0.32,
    actionWeights: { append: 0.18, prepend: 0.14, splice: 0.68 },
  },
  {
    archetype: "drifter",
    patience: 0.24,
    searchBias: 0.42,
    secondaryRandomBias: 0.56,
    localBias: 0.26,
    noveltyBias: 0.56,
    forkBias: 0.12,
    loopBias: 0.12,
    noise: 0.5,
    actionWeights: { append: 0.34, prepend: 0.2, splice: 0.46 },
  },
];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-zA-ZÀ-ÿ]+/)
    .filter((token) => token.length >= 3);
}

export function buildAgentProfile(agent: SimAgent): SimAgentProfile {
  const rng = createRng(`sim-profile:${agent.id}`);
  const base = ARCHETYPES[Math.floor(rng() * ARCHETYPES.length)];
  const primaryFamily = MOTIF_FAMILIES[Math.floor(rng() * MOTIF_FAMILIES.length)];
  const secondaryFamily = MOTIF_FAMILIES[Math.floor(rng() * MOTIF_FAMILIES.length)];
  const motifs = [
    ...sampleUniqueItems(primaryFamily, 4, rng),
    ...sampleUniqueItems(secondaryFamily, 2, rng),
  ].filter((term, index, items) => items.indexOf(term) === index);
  const queryTerms = [
    ...sampleUniqueItems(primaryFamily, 5, rng),
    ...sampleUniqueItems(secondaryFamily, 3, rng),
    ...sampleUniqueItems(MOTIF_WORDS, 2, rng),
  ].filter((term, index, items) => items.indexOf(term) === index);

  return {
    ...base,
    id: agent.id,
    displayName: agent.displayName,
    motifs,
    queryTerms,
    patience: clamp(base.patience + (rng() - 0.5) * 0.1, 0.05, 0.9),
    searchBias: clamp(base.searchBias + (rng() - 0.5) * 0.08, 0.05, 0.95),
    secondaryRandomBias: clamp(base.secondaryRandomBias + (rng() - 0.5) * 0.1, 0, 1),
    localBias: clamp(base.localBias + (rng() - 0.5) * 0.1, 0, 1),
    noveltyBias: clamp(base.noveltyBias + (rng() - 0.5) * 0.1, 0, 1),
    forkBias: clamp(base.forkBias + (rng() - 0.5) * 0.1, 0, 1),
    loopBias: clamp(base.loopBias + (rng() - 0.5) * 0.1, 0, 1),
    noise: clamp(base.noise + (rng() - 0.5) * 0.1, 0.05, 1),
  };
}

export function chooseQuery(
  profile: SimAgentProfile,
  recentTexts: string[],
  rng: () => number,
): string {
  const recentTokens = sampleUniqueItems(
    recentTexts.flatMap((text) => tokenize(text)),
    6,
    rng,
  );
  const pool = recentTokens.length > 0 && rng() < 0.55
    ? [...profile.queryTerms, ...recentTokens]
    : profile.queryTerms;
  return pool[Math.floor(rng() * pool.length)];
}

export function buildNodeText(
  profile: SimAgentProfile,
  sourceTexts: string[],
  rng: () => number,
): string {
  const sourceWords = sampleUniqueItems(
    sourceTexts.flatMap((text) => tokenize(text)),
    5,
    rng,
  );
  const targetLength = 4 + Math.floor(rng() * 5);
  const words: string[] = [];

  if (rng() < 0.2) {
    words.push(...CONNECTORS[Math.floor(rng() * CONNECTORS.length)].split(" "));
  }

  while (words.length < targetLength) {
    const roll = rng();
    if (roll < 0.42) {
      words.push(profile.motifs[Math.floor(rng() * profile.motifs.length)]);
      continue;
    }
    if (sourceWords.length > 0 && roll < 0.8) {
      words.push(sourceWords[Math.floor(rng() * sourceWords.length)]);
      continue;
    }
    words.push(MOTIF_WORDS[Math.floor(rng() * MOTIF_WORDS.length)]);
  }

  const text = words.slice(0, targetLength).join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
