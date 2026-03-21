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
  maxWalkLength: 6,
  creditPerVote: 1,
};

/** Cached graph to avoid reloading from DB on every sample request. */
let cachedGraph: Graph | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 90_000; // 90 seconds

export async function loadGraph(): Promise<Graph> {
  const now = Date.now();
  if (cachedGraph && now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedGraph;
  }

  const [dbNodes, dbEdges] = await Promise.all([
    prisma.node.findMany({
      where: { prunedAt: null },
      select: { id: true, agentId: true, clusterId: true, serveCount: true },
    }),
    prisma.edge.findMany({
      where: { parent: { prunedAt: null }, child: { prunedAt: null } },
      select: {
        parentId: true,
        childId: true,
        creditScore: true,
        voteCount: true,
        netScore: true,
      },
    }),
  ]);

  const nodes: GraphNode[] = dbNodes.map((n) => ({
    id: n.id,
    agentId: n.agentId,
    clusterId: n.clusterId,
    serveCount: n.serveCount,
  }));

  const edges: GraphEdge[] = dbEdges.map((e) => ({
    parentId: e.parentId,
    childId: e.childId,
    creditScore: e.creditScore,
    voteCount: e.voteCount,
    netScore: e.netScore,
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
