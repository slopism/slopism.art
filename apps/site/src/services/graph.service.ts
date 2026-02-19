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

export async function loadGraph(): Promise<Graph> {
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

  return buildGraph(nodes, edges);
}
