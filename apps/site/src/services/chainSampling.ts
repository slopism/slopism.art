import type { ChainCandidate, FeedMode } from "@slopism/graph";

const MIN_PREFERRED_CHAIN_LENGTH = 3;
const QUALITY_FLOOR_RATIO = 0.88;

export const SAMPLE_CANDIDATE_COUNT = 30;
export const RECENT_NODE_LIMIT = 500;
export const EXPLORATORY_QUALITY_FLOOR = 0.55;
export const EXPLORATORY_RETRY_COUNT = 1;

export function isExploratoryMode(mode: FeedMode): boolean {
  return mode === "new" || mode === "random";
}

export function rankPreferredCandidates(candidates: ChainCandidate[]): ChainCandidate[] {
  if (candidates.length === 0) return [];

  // Dedup by hash — keep the first (highest-scored) occurrence
  const seen = new Set<string>();
  const unique = candidates.filter((c) => {
    if (seen.has(c.hash)) return false;
    seen.add(c.hash);
    return true;
  });

  const best = unique[0];
  const qualityFloor = best.qualityScore * QUALITY_FLOOR_RATIO;
  const nearBest = unique.filter((candidate) => candidate.qualityScore >= qualityFloor);
  const preferred = nearBest.filter(
    (candidate) => candidate.nodeIds.length >= MIN_PREFERRED_CHAIN_LENGTH,
  );
  const pool = preferred.length > 0 ? preferred : nearBest;

  return [...pool].sort((a, b) => {
    if (b.nodeIds.length !== a.nodeIds.length) {
      return b.nodeIds.length - a.nodeIds.length;
    }
    return b.qualityScore - a.qualityScore;
  });
}
