import { prisma } from "@slopism/db";

export type EdgeResponse = {
  sourceId: string;
  targetId: string;
  creditScore: number;
};

/**
 * Fetch edges where BOTH parent and child are in the given set of node IDs.
 * Used by the graph renderer to show connections between visible nodes.
 */
export async function getEdgesBetween(
  nodeIds: string[],
  limit = 50_000,
): Promise<EdgeResponse[]> {
  if (nodeIds.length === 0) return [];
  // Safeguard: Postgres IN clause becomes slow with too many IDs
  if (nodeIds.length > 10_000) return [];

  const edges = await prisma.edge.findMany({
    where: {
      parentId: { in: nodeIds },
      childId: { in: nodeIds },
    },
    select: {
      parentId: true,
      childId: true,
      creditScore: true,
    },
    take: limit,
  });

  return edges.map((e) => ({
    sourceId: e.parentId,
    targetId: e.childId,
    creditScore: e.creditScore,
  }));
}
