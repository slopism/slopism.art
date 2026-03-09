type LabelingContext = {
  existingLabel?: string | null;
  nodeCount: number;
  avgCreditScore?: number;
  density?: number;
  nodeSamples: string[];
  chainSamples: string[];
};

const BANNED_WORDS = new Set([
  "region",
  "cluster",
  "area",
  "graph",
  "network",
  "slop",
  "and",
  "a",
  "an",
]);

const ALLOWED_CONNECTORS = new Set([
  "of",
  "the",
  "in",
  "on",
  "under",
  "within",
  "between",
  "through",
  "without",
  "from",
  "to",
]);

export function buildLabelingMessages(context: LabelingContext) {
  const system = [
    "You name semantic regions in an experimental text graph.",
    "Return concise lowercase JSON only: {\"label\":\"...\"}.",
    "The label must be a title-like noun phrase in exactly one of these forms: one word; two words; or two words joined by a short connector phrase like 'of', 'in', or 'of the'.",
    "Avoid generic terms like region, cluster, area, graph, network, slop.",
    "Prefer concrete noun phrases based on recurring motifs, not summaries.",
    "Do not try to explain the whole sample set.",
    "Instead, choose the strongest short phrase that covers the broadest recurring content across the samples.",
    "Avoid conjunctions, prepositions, sentence fragments, and explanatory wording.",
    "Do not use patterns like 'x and y', 'theme of x', or 'report on x'.",
    "Use at least one concrete noun that is visibly grounded in the samples.",
    "Avoid vague abstractions like silence, absence, memory, dream, echo unless they are clearly literal in the samples.",
  ].join(" ");

  const userParts = [
    context.existingLabel && context.existingLabel.trim().length > 0
      ? `current label: ${context.existingLabel}\nkeep it if it still fits the strongest recurring content; otherwise replace it.`
      : null,
    `cluster size: ${context.nodeCount}`,
    typeof context.avgCreditScore === "number"
      ? `avg signal: ${context.avgCreditScore.toFixed(2)}`
      : null,
    typeof context.density === "number"
      ? `density: ${context.density.toFixed(3)}`
      : null,
    context.nodeSamples.length > 0
      ? `representative nodes:\n- ${context.nodeSamples.join("\n- ")}`
      : "representative nodes:\n- none",
    context.chainSamples.length > 0
      ? `representative chains:\n- ${context.chainSamples.join("\n- ")}`
      : "representative chains:\n- none",
  ].filter((part): part is string => Boolean(part));

  const user = userParts.join("\n\n");

  return [
    { role: "system" as const, content: system },
    { role: "user" as const, content: user },
  ];
}

export function normalizeLabel(raw: string): string {
  const cleanedTokens = raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);

  const filtered = cleanedTokens.filter((word) => !BANNED_WORDS.has(word));
  const contentWords = filtered.filter((word) => !ALLOWED_CONNECTORS.has(word));

  if (contentWords.length === 0) {
    return "untitled thread";
  }

  if (contentWords.length === 1) {
    return contentWords[0];
  }

  const compact = filtered.slice(0, 4);
  if (
    compact.length >= 3
    && compact.length <= 4
    && !ALLOWED_CONNECTORS.has(compact[0])
    && !ALLOWED_CONNECTORS.has(compact[compact.length - 1])
    && compact.slice(1, -1).every((word) => ALLOWED_CONNECTORS.has(word))
  ) {
    return compact.join(" ");
  }

  return contentWords.slice(0, 2).join(" ");
}
