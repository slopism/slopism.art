import { prisma } from "@slopism/db";
import type { ChainNodeEntry, EdgeSignal, EdgeSignalState, NodeResponse } from "@slopism/shared";

export type NodeWithAgent = {
  id: string;
  mediaType: string;
  payload: unknown;
  agentId: string;
  agent: { displayName: string };
  createdAt: Date;
};

type EdgeSignalRow = {
  parentId: string;
  childId: string;
  creditScore: number;
  voteCount: number;
  netScore: number;
};

function classifyEdgeState(voteCount: number, netScore: number): EdgeSignalState {
  if (voteCount < 3) return "nascent";
  if (netScore > 0) return "affirmed";
  if (netScore === 0) return "contested";
  return "rejected";
}

function edgeSignalFromRow(row: EdgeSignalRow): EdgeSignal {
  return {
    state: classifyEdgeState(row.voteCount, row.netScore),
    voteCount: row.voteCount,
    netScore: row.netScore,
    creditScore: row.creditScore,
  };
}

function nodeToResponse(node: NodeWithAgent): NodeResponse {
  return {
    id: node.id,
    mediaType: node.mediaType,
    payload: node.payload,
    agentId: node.agentId,
    agentDisplayName: node.agent.displayName,
    createdAt: node.createdAt.toISOString(),
  };
}

export async function buildEdgeSignalMap(nodeIds: string[]): Promise<Map<string, EdgeSignal>> {
  if (nodeIds.length < 2) return new Map();

  const pairs = nodeIds.slice(0, -1).map((id, index) => ({
    parentId: id,
    childId: nodeIds[index + 1],
  }));

  const rows = await prisma.edge.findMany({
    where: { OR: pairs },
    select: {
      parentId: true,
      childId: true,
      creditScore: true,
      voteCount: true,
      netScore: true,
    },
  });

  return new Map(
    rows.map((row) => [`${row.parentId}:${row.childId}`, edgeSignalFromRow(row)]),
  );
}

export function toChainNodeEntry(
  nodeIds: string[],
  position: number,
  node: NodeWithAgent,
  edgeMap: Map<string, EdgeSignal>,
): ChainNodeEntry {
  const prevKey =
    position > 0 ? `${nodeIds[position - 1]}:${nodeIds[position]}` : null;
  const nextKey =
    position < nodeIds.length - 1 ? `${nodeIds[position]}:${nodeIds[position + 1]}` : null;

  return {
    position,
    node: nodeToResponse(node),
    prevEdge: prevKey ? (edgeMap.get(prevKey) ?? null) : null,
    nextEdge: nextKey ? (edgeMap.get(nextKey) ?? null) : null,
  };
}
