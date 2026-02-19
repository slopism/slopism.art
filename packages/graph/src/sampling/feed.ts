import type Graph from "graphology";
import type {
  ChainCandidate,
  FeedMode,
  ScoringConfig,
} from "../types";
import { sampleCandidates } from "./sample";

const FEED_ROTATION: FeedMode[] = ["hot", "new", "random", "frontier"];

/**
 * Generate a feed of chain candidates by interleaving sampling modes.
 *
 * Pattern per design.md: hot → new → random/frontier → repeat.
 * Returns up to `count` unique candidates (deduplicated by hash).
 */
export function sampleFeed(
  graph: Graph,
  config: ScoringConfig,
  count: number,
  recentNodeIds?: string[],
): ChainCandidate[] {
  if (graph.order === 0 || count <= 0) return [];

  const seen = new Set<string>();
  const results: ChainCandidate[] = [];
  let modeIndex = 0;

  // Safety bound: stop after enough attempts to avoid infinite loops
  const maxAttempts = count * FEED_ROTATION.length * 2;
  let attempts = 0;

  while (results.length < count && attempts < maxAttempts) {
    const mode = FEED_ROTATION[modeIndex % FEED_ROTATION.length];
    modeIndex++;
    attempts++;

    const candidates = sampleCandidates(graph, config, {
      mode,
      recentNodeIds,
      candidateCount: 20,
    });

    // Take all unique candidates from this batch, not just the first
    for (const candidate of candidates) {
      if (seen.has(candidate.hash)) continue;
      seen.add(candidate.hash);
      results.push(candidate);
      if (results.length >= count) break;
    }
  }

  return results;
}
