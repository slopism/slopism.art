import type { ChainFeatures } from "../types";

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;

  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }

  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (denom === 0) return 0;

  return dot / denom;
}

export function coherence(embeddings: number[][]): number {
  if (embeddings.length < 2) return 0;

  let totalSim = 0;
  for (let i = 0; i < embeddings.length - 1; i++) {
    totalSim += cosineSimilarity(embeddings[i], embeddings[i + 1]);
  }

  return totalSim / (embeddings.length - 1);
}

export function surprise(embeddings: number[][]): number {
  return 1 - coherence(embeddings);
}

export function arc(embeddings: number[][]): number {
  if (embeddings.length < 2) return 0;
  return 1 - cosineSimilarity(embeddings[0], embeddings[embeddings.length - 1]);
}

export function clusterDiversity(clusterIds: (string | null)[]): number {
  const distinct = new Set(clusterIds.filter((id) => id !== null));
  return distinct.size;
}

export function agentMix(agentIds: string[], chainLength: number): number {
  if (chainLength === 0) return 0;
  const distinct = new Set(agentIds);
  return distinct.size / chainLength;
}

export function extractFeatures(
  embeddings: number[][],
  clusterIds: (string | null)[],
  agentIds: string[],
  chainLength: number,
): ChainFeatures {
  const coh = coherence(embeddings);
  return {
    coherence: coh,
    surprise: 1 - coh,
    arc: arc(embeddings),
    clusterDiversity: clusterDiversity(clusterIds),
    agentMix: agentMix(agentIds, chainLength),
  };
}
