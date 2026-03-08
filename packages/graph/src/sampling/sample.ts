import type Graph from "graphology";
import type {
  ChainCandidate,
  SampleOptions,
  ScoringConfig,
} from "../types";
import { weightedWalk } from "./walk";
import {
  hotStartNode,
  newStartNode,
  randomStartNode,
  computeNodeCredits,
} from "./modes";
import { extractFeatures } from "../scoring/features";
import { scoreChain } from "../scoring/quality";
import { hashChain } from "../chains/hash";

function pickStartNode(
  graph: Graph,
  options: SampleOptions,
  credits: Map<string, number>,
): string {
  switch (options.mode) {
    case "hot":
      return hotStartNode(graph, credits);
    case "new":
      return newStartNode(graph, options.recentNodeIds ?? []);
    case "random":
      return randomStartNode(graph);
  }
}

const MODE_TEMPERATURE: Record<SampleOptions["mode"], number> = {
  hot: 0.5,
  new: 0.8,
  random: 0,
};

const EXPLORATION_CONSTANT = 1.75;

function scoreWalk(
  graph: Graph,
  walk: string[],
  config: ScoringConfig,
): number {
  if (walk.length < 2) return 0;

  const embeddings: number[][] = [];
  const clusterIds: (string | null)[] = [];
  const agentIds: string[] = [];

  for (const nodeId of walk) {
    const embedding = graph.getNodeAttribute(nodeId, "embedding") as
      | number[]
      | undefined;
    if (embedding) embeddings.push(embedding);
    clusterIds.push(
      graph.getNodeAttribute(nodeId, "clusterId") as string | null,
    );
    agentIds.push(graph.getNodeAttribute(nodeId, "agentId") as string);
  }

  const features = extractFeatures(
    embeddings,
    clusterIds,
    agentIds,
    walk.length,
  );
  return scoreChain(features, config);
}

function walkHotness(graph: Graph, walk: string[]): number {
  let total = 0;
  for (let i = 0; i < walk.length - 1; i++) {
    const source = walk[i];
    const target = walk[i + 1];
    if (!graph.hasEdge(source, target)) continue;
    const edgeKey = graph.edge(source, target);
    if (!edgeKey) continue;
    total +=
      (graph.getEdgeAttribute(edgeKey, "creditScore") as number | undefined) ??
      0;
  }
  return total;
}

type RankedCandidate = ChainCandidate & {
  hotness: number;
  bridgeTransitions: number;
  hasOlderNode: boolean;
};

function analyzeRecencyMix(
  walk: string[],
  recentSet: Set<string>,
): {
  hasRecent: boolean;
  hasOlder: boolean;
  bridgeTransitions: number;
} {
  let hasRecent = false;
  let hasOlder = false;
  let bridgeTransitions = 0;

  for (let i = 0; i < walk.length; i++) {
    const currentIsRecent = recentSet.has(walk[i]);
    if (currentIsRecent) hasRecent = true;
    else hasOlder = true;

    if (i < walk.length - 1) {
      const nextIsRecent = recentSet.has(walk[i + 1]);
      if (currentIsRecent !== nextIsRecent) bridgeTransitions += 1;
    }
  }

  return { hasRecent, hasOlder, bridgeTransitions };
}

/**
 * Sample N candidate walks from the graph, score them, and return
 * sorted by quality (best first).
 */
export function sampleCandidates(
  graph: Graph,
  config: ScoringConfig,
  options: SampleOptions,
): ChainCandidate[] {
  if (graph.order === 0) return [];

  const candidateCount = options.candidateCount ?? 20;
  const candidates: RankedCandidate[] = [];

  // Precompute credits once for all candidates (hot/new use this)
  const needsCredits =
    options.mode === "hot";
  const credits = needsCredits ? computeNodeCredits(graph) : new Map<string, number>();

  // For "new" mode, freshness is mandatory.
  // If no valid recent IDs exist in graph, return no candidates.
  const recentSet =
    options.mode === "new"
      ? new Set((options.recentNodeIds ?? []).filter((id) => graph.hasNode(id)))
      : null;
  if (options.mode === "new" && (!recentSet || recentSet.size === 0)) {
    return [];
  }

  const isNewMode = options.mode === "new";
  const attemptBudget = isNewMode ? candidateCount * 20 : candidateCount;

  for (let i = 0; i < attemptBudget; i++) {
    const startNode = pickStartNode(graph, options, credits);
    const walk = weightedWalk(graph, startNode, config.maxWalkLength, {
      temperature: MODE_TEMPERATURE[options.mode],
      explorationConstant: EXPLORATION_CONSTANT,
    });

    if (walk.length < 2) continue;

    let bridgeTransitions = 0;
    let hasOlderNode = false;
    if (recentSet !== null) {
      const mix = analyzeRecencyMix(walk, recentSet);
      if (!mix.hasRecent) continue;
      bridgeTransitions = mix.bridgeTransitions;
      hasOlderNode = mix.hasOlder;
    }

    const qualityScore = scoreWalk(graph, walk, config);
    const hash = hashChain(walk);
    const hotness = options.mode === "new" ? walkHotness(graph, walk) : 0;

    candidates.push({
      nodeIds: walk,
      qualityScore,
      hash,
      hotness,
      bridgeTransitions,
      hasOlderNode,
    });

    if (candidates.length >= candidateCount && !isNewMode) {
      break;
    }
  }

  let ranked = candidates;
  if (options.mode === "new") {
    const mixedAge = ranked.filter((candidate) => candidate.hasOlderNode);
    if (mixedAge.length > 0) {
      ranked = mixedAge;
    }
    // New mode:
    // 1) quality first (same as hot),
    // 2) prefer walks that bridge recent<->older regions,
    // 3) then prefer walks that include older nodes,
    // 4) use hotness as final tie-break.
    ranked.sort(
      (a, b) =>
        b.qualityScore - a.qualityScore ||
        b.bridgeTransitions - a.bridgeTransitions ||
        Number(b.hasOlderNode) - Number(a.hasOlderNode) ||
        b.hotness - a.hotness,
    );
  } else {
    ranked.sort((a, b) => b.qualityScore - a.qualityScore);
  }

  return ranked
    .slice(0, candidateCount)
    .map(
      ({
        hotness: _hotness,
        bridgeTransitions: _bridgeTransitions,
        hasOlderNode: _hasOlderNode,
        ...candidate
      }) => candidate,
    );
}
