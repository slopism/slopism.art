import { prisma } from "@slopism/db";
import type { NodeWithEdgesResponse } from "@slopism/shared";

export type NodeLabelSnippet = {
  id: string;
  text: string;
  x: number;
  y: number;
  z: number;
};

function extractTextSnippet(payload: unknown): string {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "text" in payload &&
    typeof (payload as { text?: unknown }).text === "string"
  ) {
    const text = (payload as { text: string }).text.trim();
    if (text.length <= 100) return text;
    return `${text.slice(0, 97)}...`;
  }
  return "[non-text node]";
}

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

export async function getNodeLabelSnippets(
  nodeIds: string[],
): Promise<NodeLabelSnippet[]> {
  if (nodeIds.length === 0) return [];

  const rows = await prisma.node.findMany({
    where: {
      id: { in: nodeIds },
      layoutX: { not: null },
      layoutY: { not: null },
      layoutZ: { not: null },
    },
    select: {
      id: true,
      payload: true,
      layoutX: true,
      layoutY: true,
      layoutZ: true,
    },
  });

  const byId = new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        text: extractTextSnippet(row.payload),
        x: row.layoutX!,
        y: row.layoutY!,
        z: row.layoutZ!,
      },
    ]),
  );

  return nodeIds
    .map((id) => byId.get(id))
    .filter((entry): entry is NodeLabelSnippet => Boolean(entry));
}
