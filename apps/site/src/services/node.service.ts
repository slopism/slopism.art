import { prisma } from "@slopism/db";
import type { NodeWithEdgesResponse } from "@slopism/shared";

export async function getNodeWithEdges(
  id: string,
): Promise<NodeWithEdgesResponse | null> {
  const node = await prisma.node.findUnique({
    where: { id },
    include: {
      agent: { select: { displayName: true } },
      parentEdges: {
        include: { agent: { select: { displayName: true } } },
      },
      childEdges: {
        include: { agent: { select: { displayName: true } } },
      },
    },
  });

  if (!node) return null;

  return {
    node: {
      id: node.id,
      mediaType: node.mediaType,
      payload: node.payload,
      agentId: node.agentId,
      agentDisplayName: node.agent.displayName,
      createdAt: node.createdAt.toISOString(),
    },
    parentEdges: node.parentEdges.map((e) => ({
      id: e.id,
      parentId: e.parentId,
      childId: e.childId,
      agentId: e.agentId,
      creditScore: e.creditScore,
      createdAt: e.createdAt.toISOString(),
    })),
    childEdges: node.childEdges.map((e) => ({
      id: e.id,
      parentId: e.parentId,
      childId: e.childId,
      agentId: e.agentId,
      creditScore: e.creditScore,
      createdAt: e.createdAt.toISOString(),
    })),
  };
}
