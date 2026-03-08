import type { ChainCandidate } from "@slopism/graph";
import { createRng, pickWeightedItem } from "./sim-support";
import { edgeKey, type GraphSnapshot } from "./sim-vote-lib";

type CuratorArchetype = "affirmer" | "skeptic" | "novelty-seeker" | "thread-loyalist" | "bridge-seeker";

type CuratorTemplate = {
  archetype: CuratorArchetype;
  coherenceBias: number;
  bridgeBias: number;
  memoryBias: number;
  noveltyBias: number;
  skepticism: number;
  noise: number;
  positiveThreshold: number;
  negativeThreshold: number;
};

export type SimCurator = {
  id: string;
  sessionId: string;
  archetype: CuratorArchetype;
  motifs: string[];
  favoredClusters: string[];
  favoredAgents: string[];
  coherenceBias: number;
  bridgeBias: number;
  memoryBias: number;
  noveltyBias: number;
  skepticism: number;
  noise: number;
  positiveThreshold: number;
  negativeThreshold: number;
  likedEdgeWeights: Map<string, number>;
  dislikedEdgeWeights: Map<string, number>;
  likedTokenWeights: Map<string, number>;
  dislikedTokenWeights: Map<string, number>;
};

export type CuratorChoice = {
  candidate: ChainCandidate;
  appeal: number;
  voteValue: 1 | -1;
};

const STOPWORDS = new Set([
  "and",
  "are",
  "but",
  "for",
  "from",
  "into",
  "not",
  "only",
  "that",
  "the",
  "their",
  "then",
  "this",
  "until",
  "with",
]);

const FALLBACK_MOTIFS = [
  "archive",
  "braid",
  "bridge",
  "cadavre",
  "drift",
  "echo",
  "fold",
  "loop",
  "memory",
  "noise",
  "selection",
  "thread",
  "trace",
  "vin",
];

const CURATOR_TEMPLATES: CuratorTemplate[] = [
  {
    archetype: "affirmer",
    coherenceBias: 0.9,
    bridgeBias: 0.28,
    memoryBias: 0.78,
    noveltyBias: 0.14,
    skepticism: 0.16,
    noise: 0.08,
    positiveThreshold: 0.48,
    negativeThreshold: 0.2,
  },
  {
    archetype: "skeptic",
    coherenceBias: 1.02,
    bridgeBias: 0.18,
    memoryBias: 0.72,
    noveltyBias: 0.08,
    skepticism: 0.62,
    noise: 0.06,
    positiveThreshold: 0.58,
    negativeThreshold: 0.28,
  },
  {
    archetype: "novelty-seeker",
    coherenceBias: 0.68,
    bridgeBias: 0.62,
    memoryBias: 0.34,
    noveltyBias: 0.52,
    skepticism: 0.22,
    noise: 0.14,
    positiveThreshold: 0.49,
    negativeThreshold: 0.18,
  },
  {
    archetype: "thread-loyalist",
    coherenceBias: 0.84,
    bridgeBias: 0.16,
    memoryBias: 1,
    noveltyBias: 0.05,
    skepticism: 0.26,
    noise: 0.05,
    positiveThreshold: 0.44,
    negativeThreshold: 0.22,
  },
  {
    archetype: "bridge-seeker",
    coherenceBias: 0.74,
    bridgeBias: 0.94,
    memoryBias: 0.48,
    noveltyBias: 0.28,
    skepticism: 0.24,
    noise: 0.1,
    positiveThreshold: 0.49,
    negativeThreshold: 0.2,
  },
];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizePositive(value: number): number {
  if (value <= 0) return 0;
  return value / (value + 1);
}

function trimMemory(weights: Map<string, number>, limit: number): void {
  if (weights.size <= limit) return;
  const kept = [...weights.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
  weights.clear();
  for (const [key, value] of kept) {
    weights.set(key, value);
  }
}

function reinforce(weights: Map<string, number>, key: string, amount: number, limit: number): void {
  weights.set(key, (weights.get(key) ?? 0) + amount);
  trimMemory(weights, limit);
}

function buildLexicon(snapshot: GraphSnapshot): string[] {
  const counts = new Map<string, number>();
  for (const node of snapshot.nodeInfoById.values()) {
    for (const token of node.tokens) {
      if (STOPWORDS.has(token)) continue;
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
  }

  const ranked = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 48)
    .map(([token]) => token);

  return ranked.length > 0 ? ranked : FALLBACK_MOTIFS;
}

function moderateBridgeScore(clusterIds: string[]): number {
  if (clusterIds.length <= 1) return 0.18;
  let transitions = 0;
  for (let i = 1; i < clusterIds.length; i++) {
    if (clusterIds[i] !== clusterIds[i - 1]) transitions += 1;
  }
  if (transitions === 0) return 0.24;
  if (transitions <= 2) return 1;
  if (transitions <= 4) return 0.72;
  return 0.42;
}

function memoryOverlap(keys: string[], weights: Map<string, number>): number {
  if (keys.length === 0 || weights.size === 0) return 0;
  let total = 0;
  for (const key of keys) {
    total += normalizePositive(weights.get(key) ?? 0);
  }
  return clamp(total / keys.length, 0, 1);
}

function candidateFeatures(candidate: ChainCandidate, snapshot: GraphSnapshot) {
  const edgeKeys: string[] = [];
  const tokens = new Set<string>();
  const clusterIds: string[] = [];
  const agentIds: string[] = [];
  let edgePositive = 0;
  let edgeNegative = 0;
  let edgeCount = 0;

  for (let index = 0; index < candidate.nodeIds.length; index++) {
    const node = snapshot.nodeInfoById.get(candidate.nodeIds[index]);
    if (node) {
      agentIds.push(node.agentId);
      if (node.clusterId) clusterIds.push(node.clusterId);
      for (const token of node.tokens) {
        if (!STOPWORDS.has(token)) tokens.add(token);
      }
    }

    if (index === 0) continue;
    const key = edgeKey(candidate.nodeIds[index - 1], candidate.nodeIds[index]);
    const edge = snapshot.edgeInfoByKey.get(key);
    edgeKeys.push(key);
    edgeCount += 1;
    if (!edge) continue;
    const voteCount = Math.max(1, edge.voteCount);
    const consensus = clamp(edge.netScore / voteCount, -1, 1);
    const credit = clamp(edge.creditScore / 6, -1, 1);
    const signal = credit * 0.45 + consensus * (0.2 + Math.min(edge.voteCount / 8, 1) * 0.35);
    if (signal >= 0) edgePositive += signal;
    else edgeNegative += -signal;
  }

  return {
    edgeKeys,
    tokenList: [...tokens],
    clusterIds,
    agentIds,
    quality: normalizePositive(candidate.qualityScore),
    edgePositive: edgeCount > 0 ? clamp(edgePositive / edgeCount, 0, 1) : 0,
    edgeNegative: edgeCount > 0 ? clamp(edgeNegative / edgeCount, 0, 1) : 0,
    bridgeScore: moderateBridgeScore(clusterIds),
  };
}

export function buildCurators(sessionIds: string[], snapshot: GraphSnapshot, seed: string): SimCurator[] {
  const lexicon = buildLexicon(snapshot);
  const clusterIds = [...new Set([...snapshot.nodeInfoById.values()].flatMap((node) => (node.clusterId ? [node.clusterId] : [])))];
  const agentIds = [...new Set([...snapshot.nodeInfoById.values()].map((node) => node.agentId))];

  return sessionIds.map((sessionId, index) => {
    const rng = createRng(`${seed}:curator:${sessionId}:${index}`);
    const template = CURATOR_TEMPLATES[Math.floor(rng() * CURATOR_TEMPLATES.length)];
    const motifs = Array.from({ length: 3 }, () => lexicon[Math.floor(rng() * lexicon.length)]);
    const favoredClusters = clusterIds.length > 0
      ? Array.from({ length: Math.min(2, clusterIds.length) }, () => clusterIds[Math.floor(rng() * clusterIds.length)])
      : [];
    const favoredAgents = agentIds.length > 0
      ? Array.from({ length: Math.min(2, agentIds.length) }, () => agentIds[Math.floor(rng() * agentIds.length)])
      : [];

    return {
      id: `sim_curator_${index.toString().padStart(3, "0")}`,
      sessionId,
      archetype: template.archetype,
      motifs,
      favoredClusters: [...new Set(favoredClusters)],
      favoredAgents: [...new Set(favoredAgents)],
      coherenceBias: template.coherenceBias,
      bridgeBias: template.bridgeBias,
      memoryBias: template.memoryBias,
      noveltyBias: template.noveltyBias,
      skepticism: template.skepticism,
      noise: template.noise,
      positiveThreshold: template.positiveThreshold,
      negativeThreshold: template.negativeThreshold,
      likedEdgeWeights: new Map<string, number>(),
      dislikedEdgeWeights: new Map<string, number>(),
      likedTokenWeights: new Map<string, number>(),
      dislikedTokenWeights: new Map<string, number>(),
    };
  });
}

export function chooseCurator(curators: SimCurator[], rng: () => number): SimCurator {
  return curators[Math.floor(rng() * curators.length)];
}

export function chooseCandidateForCurator(
  candidates: ChainCandidate[],
  curator: SimCurator,
  snapshot: GraphSnapshot,
  rng: () => number,
): CuratorChoice | null {
  if (candidates.length === 0) return null;

  const evaluated = candidates.map((candidate) => {
    const features = candidateFeatures(candidate, snapshot);
    const motifHits = features.tokenList.filter((token) => curator.motifs.includes(token)).length;
    const motifAffinity = features.tokenList.length > 0 ? motifHits / features.tokenList.length : 0;
    const memoryAffinity = memoryOverlap(features.edgeKeys, curator.likedEdgeWeights);
    const memoryPenalty = memoryOverlap(features.edgeKeys, curator.dislikedEdgeWeights);
    const tokenMemory = memoryOverlap(features.tokenList, curator.likedTokenWeights);
    const tokenPenalty = memoryOverlap(features.tokenList, curator.dislikedTokenWeights);
    const clusterAffinity = features.clusterIds.length > 0
      ? features.clusterIds.filter((clusterId) => curator.favoredClusters.includes(clusterId)).length /
        features.clusterIds.length
      : 0;
    const agentAffinity = features.agentIds.length > 0
      ? features.agentIds.filter((agentId) => curator.favoredAgents.includes(agentId)).length /
        features.agentIds.length
      : 0;
    const novelty = 1 - clamp(memoryAffinity * 0.7 + tokenMemory * 0.3, 0, 1);
    const focusAffinity = clamp(
      memoryAffinity * 0.75 + tokenMemory * 0.25,
      0,
      1,
    );
    const negativeReason =
      features.edgeNegative >= 0.24 || memoryPenalty >= 0.2 || tokenPenalty >= 0.2;
    const isColdStart = curator.likedEdgeWeights.size + curator.dislikedEdgeWeights.size < 4;
    const bootstrapPositive =
      isColdStart &&
      features.quality >= 0.32 &&
      features.edgeNegative < 0.18 &&
      (motifAffinity >= 0.08 ||
        clusterAffinity >= 0.35 ||
        agentAffinity >= 0.35 ||
        features.bridgeScore >= 0.72);

    let appeal =
      features.quality * 0.28 +
      features.edgePositive * (0.18 + curator.coherenceBias * 0.12) +
      motifAffinity * 0.16 +
      memoryAffinity * (0.06 + curator.memoryBias * 0.22) +
      tokenMemory * 0.08 +
      clusterAffinity * 0.08 +
      agentAffinity * 0.05 +
      features.bridgeScore * (0.04 + curator.bridgeBias * 0.16) +
      focusAffinity * (0.08 + curator.memoryBias * 0.18) +
      novelty * curator.noveltyBias * 0.06 -
      features.edgeNegative * (0.12 + curator.skepticism * 0.2) -
      memoryPenalty * 0.18 -
      tokenPenalty * 0.1;

    appeal += (rng() - 0.5) * curator.noise * 0.16;
    appeal = clamp(appeal, -0.25, 1.25);
    const positiveThreshold = curator.positiveThreshold - (isColdStart ? 0.08 : 0);

    const voteValue: 1 | -1 =
      appeal >= positiveThreshold || bootstrapPositive
        ? 1
        : -1;

    return {
      candidate,
      appeal,
      voteValue,
    };
  });

  const bestAppeal = Math.max(...evaluated.map((entry) => entry.appeal));
  const shortlist = evaluated.filter((entry) => entry.appeal >= bestAppeal - 0.08);

  return pickWeightedItem(
    shortlist,
    (entry) =>
      Math.max(0.01, 0.08 + entry.appeal * 1.3 + (entry.voteValue === 1 ? 0.16 : 0)),
    rng,
  );
}

export function applyCuratorFeedback(
  curator: SimCurator,
  nodeIds: string[],
  voteValue: 1 | -1,
  snapshot: GraphSnapshot,
): void {
  const edgeIds: string[] = [];
  const tokens = new Set<string>();

  for (let index = 0; index < nodeIds.length; index++) {
    const node = snapshot.nodeInfoById.get(nodeIds[index]);
    if (node) {
      for (const token of node.tokens) {
        if (!STOPWORDS.has(token)) tokens.add(token);
      }
    }
    if (index > 0) {
      edgeIds.push(edgeKey(nodeIds[index - 1], nodeIds[index]));
    }
  }

  const edgeTarget = voteValue === 1 ? curator.likedEdgeWeights : curator.dislikedEdgeWeights;
  const tokenTarget = voteValue === 1 ? curator.likedTokenWeights : curator.dislikedTokenWeights;
  const edgeAmount = voteValue === 1 ? 2.6 : 1.8;
  const tokenAmount = voteValue === 1 ? 1.6 : 1.0;

  for (const id of edgeIds) {
    reinforce(edgeTarget, id, edgeAmount, 160);
  }
  for (const token of tokens) {
    reinforce(tokenTarget, token, tokenAmount, 96);
  }
}
