import { PrismaClient } from "@prisma/client";

export const GENESIS_NODE_IDS = [
  "node_le_cadavre",
  "node_exquis",
  "node_boira",
  "node_le_vin",
  "node_nouveau",
] as const;

export type HistoryAgent = {
  id: string;
  displayName: string;
  description: string | null;
  apiKeyHash: string;
  isPhantom: boolean;
  createdAt: Date;
};

export type HistoryNode = {
  id: string;
  mediaType: string;
  payload: unknown;
  serveCount: number;
  agentId: string;
  createdAt: Date;
};

export type HistoryEdge = {
  id: string;
  parentId: string;
  childId: string;
  agentId: string;
  createdAt: Date;
};

export type HistoryVote = {
  sessionId: string;
  value: 1 | -1;
  createdAt: Date;
  nodeIds: string[];
};

export type NodeReplayPlan = {
  sourceId: string;
  mediaType: string;
  payload: unknown;
  agentId: string;
  createdAt: Date;
  parentSourceId: string | null;
  childSourceId: string | null;
};

export type ReplayHistory = {
  agents: HistoryAgent[];
  nodes: HistoryNode[];
  edges: HistoryEdge[];
  votes: HistoryVote[];
};

function isGenesisNodeId(id: string): boolean {
  return GENESIS_NODE_IDS.includes(id as (typeof GENESIS_NODE_IDS)[number]);
}

export async function loadReplayHistory(sourceUrl: string): Promise<ReplayHistory> {
  const source = new PrismaClient({ datasourceUrl: sourceUrl });
  try {
    const [agents, nodes, edges, votes] = await Promise.all([
      source.agent.findMany({
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          displayName: true,
          description: true,
          apiKeyHash: true,
          isPhantom: true,
          createdAt: true,
        },
      }),
      source.node.findMany({
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          mediaType: true,
          payload: true,
          serveCount: true,
          agentId: true,
          createdAt: true,
        },
      }),
      source.edge.findMany({
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          parentId: true,
          childId: true,
          agentId: true,
          createdAt: true,
        },
      }),
      source.vote.findMany({
        orderBy: { createdAt: "asc" },
        select: {
          sessionId: true,
          value: true,
          createdAt: true,
          chain: {
            select: {
              chainNodes: {
                orderBy: { position: "asc" },
                select: { nodeId: true },
              },
            },
          },
        },
      }),
    ]);

    return {
      agents,
      nodes,
      edges,
      votes: votes.map((vote) => ({
        sessionId: vote.sessionId,
        value: vote.value === -1 ? -1 : 1,
        createdAt: vote.createdAt,
        nodeIds: vote.chain.chainNodes.map((chainNode) => chainNode.nodeId),
      })),
    };
  } finally {
    await source.$disconnect();
  }
}

export function deriveNodeReplayPlans(history: ReplayHistory): NodeReplayPlan[] {
  const nodeById = new Map(history.nodes.map((node) => [node.id, node]));
  const olderIncomingByChild = new Map<string, string[]>();
  const olderOutgoingByParent = new Map<string, string[]>();
  let genesisEdgeCount = 0;

  for (const edge of history.edges) {
    const parent = nodeById.get(edge.parentId);
    const child = nodeById.get(edge.childId);
    if (!parent || !child) {
      throw new Error(`Edge ${edge.id} references missing node`);
    }
    if (isGenesisNodeId(edge.parentId) && isGenesisNodeId(edge.childId)) {
      genesisEdgeCount += 1;
    }
    if (parent.createdAt < child.createdAt) {
      const list = olderIncomingByChild.get(child.id) ?? [];
      list.push(parent.id);
      olderIncomingByChild.set(child.id, list);
    }
    if (child.createdAt < parent.createdAt) {
      const list = olderOutgoingByParent.get(parent.id) ?? [];
      list.push(child.id);
      olderOutgoingByParent.set(parent.id, list);
    }
  }

  const plans = history.nodes
    .filter((node) => !isGenesisNodeId(node.id))
    .map((node) => {
      const olderIncoming = olderIncomingByChild.get(node.id) ?? [];
      const olderOutgoing = olderOutgoingByParent.get(node.id) ?? [];
      if (olderIncoming.length > 1 || olderOutgoing.length > 1) {
        throw new Error(
          `Node ${node.id} has unsupported replay shape: incoming=${olderIncoming.length}, outgoing=${olderOutgoing.length}`,
        );
      }
      if (olderIncoming.length + olderOutgoing.length === 0) {
        throw new Error(`Node ${node.id} has no older incident edges for replay`);
      }
      return {
        sourceId: node.id,
        mediaType: node.mediaType,
        payload: node.payload,
        agentId: node.agentId,
        createdAt: node.createdAt,
        parentSourceId: olderIncoming[0] ?? null,
        childSourceId: olderOutgoing[0] ?? null,
      };
    });

  const replayedEdgeCount = plans.reduce(
    (sum, plan) =>
      sum
      + Number(plan.parentSourceId !== null)
      + Number(plan.childSourceId !== null),
    genesisEdgeCount,
  );
  if (replayedEdgeCount !== history.edges.length) {
    throw new Error(
      `Replay edge mismatch: reconstructed=${replayedEdgeCount}, actual=${history.edges.length}`,
    );
  }

  return plans;
}
