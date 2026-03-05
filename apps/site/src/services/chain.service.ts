import { prisma } from "@slopism/db";
import { sampleCandidates, hashChain, distributeCredit } from "@slopism/graph";
import type { FeedMode } from "@slopism/graph";
import type { ChainCandidate } from "@slopism/graph";
import type {
  ChainCandidateResponse,
  ChainResponse,
  VoteResponse,
  NodeResponse,
  ChainNodeEntry,
} from "@slopism/shared";
import {
  loadGraph,
  DEFAULT_SCORING_CONFIG,
  invalidateGraphCache,
} from "./graph.service";
import {
  getChainOverlayFromNodeIds as getChainOverlayFromNodeIdsInternal,
} from "./chainOverlay.service";
export {
  getChainSubstitutionsFromNodeIds,
  type ChainSubstitutionOverlay,
} from "./chainOverlay.service";

type NodeWithAgent = {
  id: string;
  mediaType: string;
  payload: unknown;
  agentId: string;
  agent: { displayName: string };
  createdAt: Date;
};

function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const maybeCode = (error as { code?: unknown }).code;
  return maybeCode === "P2002";
}

function createChainAlreadyVotedError(chainId: string): Error & {
  code: "ALREADY_VOTED";
  chainId: string;
} {
  const error = new Error("Session already voted on this chain.") as Error & {
    code: "ALREADY_VOTED";
    chainId: string;
  };
  error.name = "ChainAlreadyVotedError";
  error.code = "ALREADY_VOTED";
  error.chainId = chainId;
  return error;
}

function nodeToResponse(node: NodeWithAgent, voteCount = 0): NodeResponse {
  return {
    id: node.id,
    mediaType: node.mediaType,
    payload: node.payload,
    agentId: node.agentId,
    agentDisplayName: node.agent.displayName,
    createdAt: node.createdAt.toISOString(),
    voteCount,
  };
}

async function buildEdgeCreditMap(
  nodeIds: string[],
): Promise<Map<string, number>> {
  if (nodeIds.length < 2) return new Map();
  const pairs = nodeIds.slice(0, -1).map((id, i) => ({
    parentId: id,
    childId: nodeIds[i + 1],
  }));
  const edges = await prisma.edge.findMany({
    where: { OR: pairs },
    select: { parentId: true, childId: true, creditScore: true },
  });
  return new Map(edges.map((e) => [`${e.parentId}:${e.childId}`, e.creditScore]));
}

function adjacentVoteCount(
  nodeIds: string[],
  position: number,
  creditMap: Map<string, number>,
): number {
  let total = 0;
  if (position > 0) {
    total += creditMap.get(`${nodeIds[position - 1]}:${nodeIds[position]}`) ?? 0;
  }
  if (position < nodeIds.length - 1) {
    total += creditMap.get(`${nodeIds[position]}:${nodeIds[position + 1]}`) ?? 0;
  }
  return Math.max(0, Math.round(total));
}

const SAMPLE_CANDIDATE_COUNT = 80;
const MIN_PREFERRED_CHAIN_LENGTH = 6;
const QUALITY_FLOOR_RATIO = 0.88;

function rankPreferredCandidates(candidates: ChainCandidate[]): ChainCandidate[] {
  if (candidates.length === 0) return [];
  const best = candidates[0];
  const qualityFloor = best.qualityScore * QUALITY_FLOOR_RATIO;
  const nearBest = candidates.filter((candidate) => candidate.qualityScore >= qualityFloor);
  const preferred = nearBest.filter(
    (candidate) => candidate.nodeIds.length >= MIN_PREFERRED_CHAIN_LENGTH,
  );
  const pool = preferred.length > 0 ? preferred : nearBest;

  return [...pool].sort((a, b) => {
    if (b.nodeIds.length !== a.nodeIds.length) {
      return b.nodeIds.length - a.nodeIds.length;
    }
    return b.qualityScore - a.qualityScore;
  });
}

async function sampleChainInternal(
  mode: FeedMode,
  sessionId: string,
): Promise<ChainCandidateResponse> {
  const graph = await loadGraph();

  // Fetch hashes of chains this session already voted on
  const votedRows = await prisma.vote.findMany({
    where: { sessionId },
    select: { chain: { select: { hash: true } } },
  });
  const votedHashes = new Set(votedRows.map((v) => v.chain.hash));

  // For "new" mode, fetch recent node IDs
  let recentNodeIds: string[] | undefined;
  if (mode === "new") {
    const recent = await prisma.node.findMany({
      select: { id: true },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    recentNodeIds = recent.map((n) => n.id);
  }

  const candidates = sampleCandidates(graph, DEFAULT_SCORING_CONFIG, {
    mode,
    recentNodeIds,
    candidateCount: SAMPLE_CANDIDATE_COUNT,
  });

  // Filter out chains this session already voted on
  const unseen = votedHashes.size > 0
    ? candidates.filter((c) => !votedHashes.has(c.hash))
    : candidates;

  if (unseen.length === 0) {
    return {
      nodes: [],
      qualityScore: 0,
      materialized: false,
      chainId: null,
      totalScore: null,
    };
  }

  const ranked = rankPreferredCandidates(unseen);
  if (ranked.length === 0) {
    return {
      nodes: [],
      qualityScore: 0,
      materialized: false,
      chainId: null,
      totalScore: null,
    };
  }

  const candidateNodeIds = [...new Set(ranked.flatMap((candidate) => candidate.nodeIds))];
  const COORD_MAX = 1e4;
  const positionedRows = await prisma.node.findMany({
    where: {
      id: { in: candidateNodeIds },
      layoutX: { not: null, gt: -COORD_MAX, lt: COORD_MAX },
      layoutY: { not: null, gt: -COORD_MAX, lt: COORD_MAX },
      layoutZ: { not: null, gt: -COORD_MAX, lt: COORD_MAX },
    },
    select: { id: true },
  });
  const positionedSet = new Set(positionedRows.map((row) => row.id));

  const selected = ranked.find((candidate) => {
    let positionedCount = 0;
    for (const id of candidate.nodeIds) {
      if (positionedSet.has(id)) positionedCount += 1;
      if (positionedCount >= 2) return true;
    }
    return false;
  });
  if (!selected) {
    return {
      nodes: [],
      qualityScore: 0,
      materialized: false,
      chainId: null,
      totalScore: null,
    };
  }

  const dbNodes = await prisma.node.findMany({
    where: { id: { in: selected.nodeIds } },
    include: { agent: { select: { displayName: true } } },
  });
  const nodeMap = new Map(dbNodes.map((n) => [n.id, n]));

  const creditMap = await buildEdgeCreditMap(selected.nodeIds);

  const nodes: ChainNodeEntry[] = selected.nodeIds
    .map((id, position) => {
      const node = nodeMap.get(id);
      if (!node) return null;
      return { position, node: nodeToResponse(node, adjacentVoteCount(selected.nodeIds, position, creditMap)) };
    })
    .filter((entry): entry is ChainNodeEntry => entry !== null);

  // Check if chain already materialized
  const existing = await prisma.chain.findUnique({
    where: { hash: selected.hash },
  });

  return {
    nodes,
    qualityScore: selected.qualityScore,
    materialized: existing !== null,
    chainId: existing?.id ?? null,
    totalScore: existing?.totalScore ?? null,
  };
}

export async function sampleChain(
  mode: FeedMode,
  sessionId: string,
): Promise<ChainCandidateResponse> {
  return sampleChainInternal(mode, sessionId);
}

export async function getChain(id: string): Promise<ChainResponse | null> {
  const chain = await prisma.chain.findUnique({
    where: { id },
    include: {
      chainNodes: {
        orderBy: { position: "asc" },
        include: {
          node: { include: { agent: { select: { displayName: true } } } },
        },
      },
    },
  });

  if (!chain) return null;

  const nodeIds = chain.chainNodes
    .sort((a, b) => a.position - b.position)
    .map((cn) => cn.nodeId);
  const creditMap = await buildEdgeCreditMap(nodeIds);

  return {
    id: chain.id,
    hash: chain.hash,
    totalScore: chain.totalScore,
    geoMeanScore: chain.geoMeanScore,
    lengthBucket: chain.lengthBucket,
    loopBackToNodeId: chain.loopBackToNodeId,
    nodes: chain.chainNodes.map((cn) => ({
      position: cn.position,
      node: nodeToResponse(cn.node, adjacentVoteCount(nodeIds, cn.position, creditMap)),
    })),
    userVote: null,
    createdAt: chain.createdAt.toISOString(),
  };
}

/** Sample a chain and return its node positions from the layout. */
export async function getChainOverlay(
  mode: FeedMode,
  sessionId: string,
): Promise<{
  positions: { x: number; y: number; z: number }[];
  nodeIds: string[];
} | null> {
  const candidate = await sampleChain(mode, sessionId);
  if (candidate.nodes.length === 0) return null;

  const nodeIds = candidate.nodes.map((n) => n.node.id);
  return getChainOverlayFromNodeIdsInternal(nodeIds);
}

export async function getChainOverlayFromNodeIds(
  nodeIds: string[],
): Promise<{
  positions: { x: number; y: number; z: number }[];
  nodeIds: string[];
} | null> {
  return getChainOverlayFromNodeIdsInternal(nodeIds);
}

export async function voteOnChain(
  chainId: string | null,
  nodeIds: string[],
  sessionId: string,
  value: 1 | -1,
): Promise<VoteResponse> {
  const hash = hashChain(nodeIds);

  // Find existing chain by ID or hash, or create new
  let chain = chainId
    ? await prisma.chain.findUnique({ where: { id: chainId } })
    : await prisma.chain.findUnique({ where: { hash } });

  if (!chain) {
    const dbNodes = await prisma.node.findMany({
      where: { id: { in: nodeIds } },
      select: { id: true, payload: true },
    });
    const payloadMap = new Map(dbNodes.map((n) => [n.id, n.payload]));

    const textParts: string[] = [];
    for (const id of nodeIds) {
      const payload = payloadMap.get(id);
      if (
        payload &&
        typeof payload === "object" &&
        payload !== null &&
        "text" in payload
      ) {
        textParts.push(String((payload as { text: string }).text));
      }
    }

    const len = nodeIds.length;
    const lengthBucket =
      len <= 3 ? "micro" : len <= 7 ? "short" : len <= 15 ? "medium" : "long";

    chain = await prisma.chain.create({
      data: {
        hash,
        fullText: textParts.join(" ") || null,
        lengthBucket,
        chainNodes: {
          create: nodeIds.map((nodeId, i) => ({ nodeId, position: i })),
        },
      },
    });
  }

  // One vote per chain per session. No updates to existing vote.
  try {
    await prisma.vote.create({
      data: { sessionId, chainId: chain.id, value },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw createChainAlreadyVotedError(chain.id);
    }
    throw error;
  }

  // Recalculate total score
  const agg = await prisma.vote.aggregate({
    where: { chainId: chain.id },
    _sum: { value: true },
  });
  const totalScore = agg._sum.value ?? 0;

  await prisma.chain.update({
    where: { id: chain.id },
    data: { totalScore },
  });

  // Distribute credit to edges
  const deltas = distributeCredit(
    nodeIds,
    value,
    DEFAULT_SCORING_CONFIG.creditPerVote,
  );

  if (deltas.length > 0) {
    await prisma.$transaction(
      deltas.map((delta) =>
        prisma.edge.updateMany({
          where: { parentId: delta.parentId, childId: delta.childId },
          data: { creditScore: { increment: delta.creditDelta } },
        }),
      ),
    );
  }

  // Mark affected nodes dirty
  await prisma.node.updateMany({
    where: { id: { in: nodeIds } },
    data: { layoutDirtyAt: new Date() },
  });

  invalidateGraphCache();

  return { chainId: chain.id, totalScore, userVote: value };
}
