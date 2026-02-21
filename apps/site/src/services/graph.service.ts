import { prisma } from "@slopism/db";
import { buildGraph } from "@slopism/graph";
import type Graph from "graphology";
import type { GraphNode, GraphEdge, ScoringConfig } from "@slopism/graph";

export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  weights: {
    coherence: 0.3,
    surprise: 0.2,
    arc: 0.2,
    clusterDiversity: 0.15,
    agentMix: 0.15,
  },
  maxWalkLength: 15,
  creditPerVote: 1,
};

/** Cached graph to avoid reloading from DB on every sample request. */
let cachedGraph: Graph | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 5 * 60_000; // 5 minutes

export async function loadGraph(): Promise<Graph> {
  const now = Date.now();
  if (cachedGraph && now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedGraph;
  }

  const [dbNodes, dbEdges] = await Promise.all([
    prisma.node.findMany({
      select: { id: true, agentId: true, clusterId: true },
    }),
    prisma.edge.findMany({
      select: { parentId: true, childId: true, creditScore: true },
    }),
  ]);

  const nodes: GraphNode[] = dbNodes.map((n) => ({
    id: n.id,
    agentId: n.agentId,
    clusterId: n.clusterId,
  }));

  const edges: GraphEdge[] = dbEdges.map((e) => ({
    parentId: e.parentId,
    childId: e.childId,
    creditScore: e.creditScore,
  }));

  cachedGraph = buildGraph(nodes, edges);
  cacheTimestamp = now;
  return cachedGraph;
}

/** Explicitly invalidate cached graph after mutations (votes/credit updates). */
export function invalidateGraphCache(): void {
  cachedGraph = null;
  cacheTimestamp = 0;
}
