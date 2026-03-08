import { buildGraph, hashChain, type GraphEdge, type GraphNode } from "@slopism/graph";
import { prisma } from "../src/index";

export type SnapshotNodeInfo = {
  id: string;
  agentId: string;
  clusterId: string | null;
  serveCount: number;
  text: string;
  tokens: string[];
};

export type SnapshotEdgeInfo = {
  parentId: string;
  childId: string;
  creditScore: number;
  voteCount: number;
  netScore: number;
};

export type GraphSnapshot = {
  graph: ReturnType<typeof buildGraph>;
  recentNodeIds: string[];
  nodeCount: number;
  edgeCount: number;
  nodeInfoById: Map<string, SnapshotNodeInfo>;
  edgeInfoByKey: Map<string, SnapshotEdgeInfo>;
};

export type ChainCacheEntry = {
  id: string;
  totalScore: number;
};

function extractText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  if (!("text" in payload)) return "";
  return String((payload as { text?: unknown }).text ?? "");
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-zA-ZÀ-ÿ]+/)
    .filter((token) => token.length >= 3);
}

function lengthBucketFor(size: number): "micro" | "short" | "medium" | "long" {
  if (size <= 3) return "micro";
  if (size <= 7) return "short";
  if (size <= 15) return "medium";
  return "long";
}

export function edgeKey(parentId: string, childId: string): string {
  return `${parentId}->${childId}`;
}

export function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const maybeCode = (error as { code?: unknown }).code;
  return maybeCode === "P2002";
}

export async function loadGraphSnapshot(recentNodeLimit: number): Promise<GraphSnapshot> {
  const [dbNodes, dbEdges, recentRows] = await Promise.all([
    prisma.node.findMany({
      select: {
        id: true,
        agentId: true,
        clusterId: true,
        serveCount: true,
        payload: true,
      },
    }),
    prisma.edge.findMany({
      select: {
        parentId: true,
        childId: true,
        creditScore: true,
        voteCount: true,
        netScore: true,
      },
    }),
    prisma.node.findMany({
      select: { id: true },
      orderBy: { createdAt: "desc" },
      take: recentNodeLimit,
    }),
  ]);

  const nodeInfoById = new Map<string, SnapshotNodeInfo>();
  const graphNodes: GraphNode[] = dbNodes.map((node) => {
    const text = extractText(node.payload);
    const info: SnapshotNodeInfo = {
      id: node.id,
      agentId: node.agentId,
      clusterId: node.clusterId,
      serveCount: node.serveCount,
      text,
      tokens: tokenize(text),
    };

    nodeInfoById.set(node.id, info);
    return {
      id: node.id,
      agentId: node.agentId,
      clusterId: node.clusterId,
      serveCount: node.serveCount,
    };
  });

  const edgeInfoByKey = new Map<string, SnapshotEdgeInfo>();
  const graphEdges: GraphEdge[] = dbEdges.map((edge) => {
    const info: SnapshotEdgeInfo = {
      parentId: edge.parentId,
      childId: edge.childId,
      creditScore: edge.creditScore,
      voteCount: edge.voteCount,
      netScore: edge.netScore,
    };

    edgeInfoByKey.set(edgeKey(edge.parentId, edge.childId), info);
    return info;
  });

  return {
    graph: buildGraph(graphNodes, graphEdges),
    recentNodeIds: recentRows.map((node) => node.id),
    nodeCount: graphNodes.length,
    edgeCount: graphEdges.length,
    nodeInfoById,
    edgeInfoByKey,
  };
}

export async function ensureChainByHash(
  hash: string,
  nodeIds: string[],
  cache: Map<string, ChainCacheEntry>,
): Promise<ChainCacheEntry> {
  const cached = cache.get(hash);
  if (cached) return cached;

  let existing = await prisma.chain.findUnique({
    where: { hash },
    select: { id: true, totalScore: true },
  });

  if (!existing) {
    const dbNodes = await prisma.node.findMany({
      where: { id: { in: nodeIds } },
      select: { id: true, payload: true },
    });
    const payloadMap = new Map(dbNodes.map((node) => [node.id, node.payload]));
    const textParts = nodeIds
      .map((nodeId) => extractText(payloadMap.get(nodeId)))
      .filter((text) => text.length > 0);

    try {
      existing = await prisma.chain.create({
        data: {
          hash,
          fullText: textParts.join(" ") || null,
          lengthBucket: lengthBucketFor(nodeIds.length),
          chainNodes: {
            create: nodeIds.map((nodeId, position) => ({ nodeId, position })),
          },
        },
        select: { id: true, totalScore: true },
      });
    } catch (error) {
      if (!isUniqueConstraintError(error)) throw error;
      existing = await prisma.chain.findUnique({
        where: { hash },
        select: { id: true, totalScore: true },
      });
    }
  }

  if (!existing) {
    throw new Error(`Failed to resolve chain for hash ${hash}`);
  }

  const resolved = { id: existing.id, totalScore: existing.totalScore };
  cache.set(hash, resolved);
  return resolved;
}

export function chainHashFor(nodeIds: string[]): string {
  return hashChain(nodeIds);
}
