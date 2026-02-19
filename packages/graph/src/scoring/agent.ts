import type { AgentChainContribution } from "../types";

/**
 * Compute an agent's score across all materialized chains.
 *
 * Formula (design.md line 341):
 *   Σ (chainGeoMean × nodeCountInChain / totalNodesInChain)
 *
 * Callers collect contributions from DB — this function just sums.
 */
export function computeAgentScore(
  contributions: AgentChainContribution[],
): number {
  let score = 0;
  for (const c of contributions) {
    if (c.totalNodesInChain === 0) continue;
    score += c.chainGeoMean * (c.nodeCountInChain / c.totalNodesInChain);
  }
  return score;
}
