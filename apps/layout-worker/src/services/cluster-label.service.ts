import { prisma } from "../plugins/db.js";

const NODE_CANDIDATE_LIMIT = 48;
const CHAIN_CANDIDATE_LIMIT = 16;
const NODE_SAMPLE_LIMIT = 8;
const CHAIN_SAMPLE_LIMIT = 3;
const MAX_NODE_TEXT_LENGTH = 180;
const MAX_CHAIN_TEXT_LENGTH = 220;

export type ClusterLabelTarget = {
  id: string;
  label: string | null;
  nodeCount: number;
  avgCreditScore: number;
};

export type ClusterLabelContext = {
  clusterId: string;
  existingLabel: string | null;
  nodeCount: number;
  avgCreditScore: number;
  nodeSamples: string[];
  chainSamples: string[];
};

type NodeCandidate = {
  id: string;
  text: string;
  degree: number;
  signal: number;
};

type ChainCandidate = {
  text: string;
  overlapCount: number;
  totalScore: number;
};

function extractText(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const text = (payload as { text?: unknown }).text;
  if (typeof text !== "string") return null;
  const trimmed = text.replace(/\s+/g, " ").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function truncateText(text: string, maxLength: number): string {
  return text.length <= maxLength
    ? text
    : `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

export async function fetchClusterLabelTargets(options?: {
  limit?: number;
  minNodeCount?: number;
  onlyMissing?: boolean;
}): Promise<ClusterLabelTarget[]> {
  const limit = Math.max(1, options?.limit ?? 12);
  const minNodeCount = Math.max(1, options?.minNodeCount ?? 12);
  return prisma.cluster.findMany({
    where: {
      nodeCount: { gte: minNodeCount },
      ...(options?.onlyMissing
        ? {
            OR: [
              { label: null },
              { label: "" },
            ],
          }
        : {}),
    },
    take: limit,
    orderBy: [
      { nodeCount: "desc" },
      { avgCreditScore: "desc" },
      { updatedAt: "desc" },
    ],
    select: {
      id: true,
      label: true,
      nodeCount: true,
      avgCreditScore: true,
    },
  });
}

function scoreNodeCandidate(node: {
  id: string;
  payload: unknown;
  _count: { parentEdges: number; childEdges: number };
  parentEdges: Array<{ creditScore: number }>;
  childEdges: Array<{ creditScore: number }>;
}): NodeCandidate | null {
  const text = extractText(node.payload);
  if (!text) return null;
  const signal = [...node.parentEdges, ...node.childEdges].reduce(
    (sum, edge) => sum + Math.max(edge.creditScore, 0),
    0,
  );
  return {
    id: node.id,
    text: truncateText(text, MAX_NODE_TEXT_LENGTH),
    degree: node._count.parentEdges + node._count.childEdges,
    signal,
  };
}

function sortNodeCandidates(a: NodeCandidate, b: NodeCandidate): number {
  return (
    b.signal - a.signal
    || b.degree - a.degree
    || b.text.length - a.text.length
    || a.id.localeCompare(b.id)
  );
}

function sortChainCandidates(a: ChainCandidate, b: ChainCandidate): number {
  return (
    b.overlapCount - a.overlapCount
    || b.totalScore - a.totalScore
    || b.text.length - a.text.length
  );
}

export async function fetchClusterLabelContext(
  clusterId: string,
): Promise<ClusterLabelContext | null> {
  const cluster = await prisma.cluster.findUnique({
    where: { id: clusterId },
    select: {
      id: true,
      label: true,
      nodeCount: true,
      avgCreditScore: true,
    },
  });
  if (!cluster) return null;

  const nodeRows = await prisma.node.findMany({
    where: {
      clusterId,
      mediaType: "text",
    },
    take: NODE_CANDIDATE_LIMIT,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      payload: true,
      _count: {
        select: {
          parentEdges: true,
          childEdges: true,
        },
      },
      parentEdges: {
        select: { creditScore: true },
        take: 8,
        orderBy: { creditScore: "desc" },
      },
      childEdges: {
        select: { creditScore: true },
        take: 8,
        orderBy: { creditScore: "desc" },
      },
    },
  });

  const nodeSamples = nodeRows
    .map(scoreNodeCandidate)
    .filter((entry): entry is NodeCandidate => entry !== null)
    .sort(sortNodeCandidates)
    .slice(0, NODE_SAMPLE_LIMIT)
    .map((entry) => entry.text);

  const chainRows = await prisma.chain.findMany({
    where: {
      fullText: { not: null },
      chainNodes: {
        some: {
          node: {
            clusterId,
          },
        },
      },
    },
    take: CHAIN_CANDIDATE_LIMIT,
    orderBy: [
      { totalScore: "desc" },
      { createdAt: "desc" },
    ],
    select: {
      fullText: true,
      totalScore: true,
      chainNodes: {
        select: {
          node: {
            select: { clusterId: true },
          },
        },
      },
    },
  });

  const chainSamples = chainRows
    .map((chain) => {
      const text = chain.fullText?.replace(/\s+/g, " ").trim();
      if (!text) return null;
      const overlapCount = chain.chainNodes.reduce(
        (count, chainNode) => count + Number(chainNode.node.clusterId === clusterId),
        0,
      );
      return {
        text: truncateText(text, MAX_CHAIN_TEXT_LENGTH),
        overlapCount,
        totalScore: chain.totalScore,
      } satisfies ChainCandidate;
    })
    .filter((entry): entry is ChainCandidate => entry !== null)
    .sort(sortChainCandidates)
    .slice(0, CHAIN_SAMPLE_LIMIT)
    .map((entry) => entry.text);

  return {
    clusterId: cluster.id,
    existingLabel: cluster.label,
    nodeCount: cluster.nodeCount,
    avgCreditScore: cluster.avgCreditScore,
    nodeSamples,
    chainSamples,
  };
}

export async function writeClusterLabel(clusterId: string, label: string): Promise<void> {
  await prisma.cluster.update({
    where: { id: clusterId },
    data: { label },
  });
}
