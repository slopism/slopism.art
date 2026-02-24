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
  frontierStartNode,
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
    case "frontier":
      return frontierStartNode(graph, credits);
  }
}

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
  const candidates: ChainCandidate[] = [];

  // Precompute credits once for all candidates (hot/frontier use this)
  const needsCredits = options.mode === "hot" || options.mode === "frontier";
  const credits = needsCredits ? computeNodeCredits(graph) : new Map<string, number>();

  for (let i = 0; i < candidateCount; i++) {
    const startNode = pickStartNode(graph, options, credits);
    const walk = weightedWalk(graph, startNode, config.maxWalkLength);

    if (walk.length < 2) continue;

    const qualityScore = scoreWalk(graph, walk, config);
    const hash = hashChain(walk);

    candidates.push({
      nodeIds: walk,
      qualityScore,
      hash,
    });
  }

  candidates.sort((a, b) => b.qualityScore - a.qualityScore);
  return candidates;
}
