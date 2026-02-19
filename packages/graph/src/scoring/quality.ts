import type { ChainFeatures, ScoringConfig } from "../types";

export function scoreChain(features: ChainFeatures, config: ScoringConfig): number {
  const { weights } = config;

  return (
    weights.coherence * features.coherence +
    weights.surprise * features.surprise +
    weights.arc * features.arc +
    weights.clusterDiversity * features.clusterDiversity +
    weights.agentMix * features.agentMix
  );
}
