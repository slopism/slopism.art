import { prisma } from "@slopism/db";
import { sampleCandidates, hashChain, distributeCredit } from "@slopism/graph";
import type { FeedMode } from "@slopism/graph";
import type { ChainCandidate } from "@slopism/graph";
import type {
  ChainCandidateResponse,
  ChainResponse,
  VoteResponse,
  ChainNodeEntry,
} from "@slopism/shared";
import {
  loadGraph,
  DEFAULT_SCORING_CONFIG,
  invalidateGraphCache,
} from "./graph.service";
import {
  buildEdgeSignalMap,
  toChainNodeEntry,
  type NodeWithAgent,
} from "./chainSignals";
import {
  getChainOverlayFromNodeIds as getChainOverlayFromNodeIdsInternal,
} from "./chainOverlay.service";
import {
  EXPLORATORY_QUALITY_FLOOR,
  EXPLORATORY_RETRY_COUNT,
  isExploratoryMode,
  rankPreferredCandidates,
  RECENT_NODE_LIMIT,
  SAMPLE_CANDIDATE_COUNT,
} from "./chainSampling";
export {
  getChainSubstitutionsFromNodeIds,
  type ChainSubstitutionOverlay,
} from "./chainOverlay.service";
const COORD_MAX = 1e4;
const BEST_OF_CHAIN_TAKE = 8;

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

function emptyCandidateResponse(): ChainCandidateResponse {
  return {
    nodes: [],
    qualityScore: 0,
    materialized: false,
    chainId: null,
    totalScore: null,
  };
}
async function recordServe(nodeIds: string[]): Promise<void> {
  if (nodeIds.length === 0) return;
  await prisma.node.updateMany({
    where: { id: { in: nodeIds } },
    data: { serveCount: { increment: 1 } },
  });
}

function bumpServeCountOnGraph(graph: Awaited<ReturnType<typeof loadGraph>>, nodeIds: string[]): void {
  if (typeof graph.hasNode !== "function") return;
  for (const id of nodeIds) {
    if (!graph.hasNode(id)) continue;
    const current = (graph.getNodeAttribute(id, "serveCount") as number | undefined) ?? 0;
    graph.setNodeAttribute(id, "serveCount", current + 1);
  }
}

async function buildCandidateResponse(
  selected: ChainCandidate,
): Promise<ChainCandidateResponse> {
  const dbNodes = await prisma.node.findMany({
    where: { id: { in: selected.nodeIds } },
    include: { agent: { select: { displayName: true } } },
  });
  const nodeMap = new Map(dbNodes.map((n) => [n.id, n]));
  const edgeSignalMap = await buildEdgeSignalMap(selected.nodeIds);

  const nodes: ChainNodeEntry[] = selected.nodeIds
    .map((id, position) => {
      const node = nodeMap.get(id);
      if (!node) return null;
      return toChainNodeEntry(selected.nodeIds, position, node, edgeSignalMap);
    })
    .filter((entry): entry is ChainNodeEntry => entry !== null);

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

async function sampleChainInternal(
  graph: Awaited<ReturnType<typeof loadGraph>>,
  mode: FeedMode,
  votedHashes: Set<string>,
  recentNodeIds?: string[],
): Promise<ChainCandidateResponse> {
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
    return emptyCandidateResponse();
  }

  const ranked = rankPreferredCandidates(unseen);
  if (ranked.length === 0) {
    return emptyCandidateResponse();
  }

  const candidateNodeIds = [...new Set(ranked.flatMap((candidate) => candidate.nodeIds))];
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

  const eligible = ranked.filter((candidate) => {
    let positionedCount = 0;
    for (const id of candidate.nodeIds) {
      if (positionedSet.has(id)) positionedCount += 1;
      if (positionedCount >= 2) return true;
    }
    return false;
  });
  if (eligible.length === 0) {
    return emptyCandidateResponse();
  }

  const selected = eligible[Math.floor(Math.random() * eligible.length)];
  return buildCandidateResponse(selected);
}

async function getBestOfFallback(sessionId: string): Promise<ChainCandidateResponse> {
  const chains = await prisma.chain.findMany({
    where: { votes: { none: { sessionId } }, totalScore: { gt: 0 } },
    orderBy: [{ totalScore: "desc" }, { createdAt: "desc" }],
    take: BEST_OF_CHAIN_TAKE,
    include: {
      chainNodes: {
        orderBy: { position: "asc" },
        include: {
          node: {
            include: { agent: { select: { displayName: true } } },
          },
        },
      },
    },
  });

  const eligible = chains.filter((chain) => {
    const positionedCount = chain.chainNodes.reduce((count, chainNode) => {
      const node = chainNode.node;
      const hasPosition = node.layoutX !== null
        && node.layoutY !== null
        && node.layoutZ !== null
        && node.layoutX > -COORD_MAX && node.layoutX < COORD_MAX
        && node.layoutY > -COORD_MAX && node.layoutY < COORD_MAX
        && node.layoutZ > -COORD_MAX && node.layoutZ < COORD_MAX;
      return count + Number(hasPosition);
    }, 0);
    return positionedCount >= 2;
  });

  if (eligible.length === 0) return emptyCandidateResponse();

  const chain = eligible[Math.floor(Math.random() * eligible.length)];
  const nodeIds = chain.chainNodes.map((chainNode) => chainNode.nodeId);
  await recordServe(nodeIds);
  const edgeSignalMap = await buildEdgeSignalMap(nodeIds);

  return {
    nodes: chain.chainNodes.map((chainNode) =>
      toChainNodeEntry(nodeIds, chainNode.position, chainNode.node, edgeSignalMap)),
    qualityScore: chain.totalScore,
    materialized: true,
    chainId: chain.id,
    totalScore: chain.totalScore,
  };
}

export async function sampleChain(
  mode: FeedMode,
  sessionId: string,
): Promise<ChainCandidateResponse> {
  const graph = await loadGraph();
  const votedRows = await prisma.vote.findMany({
    where: { sessionId },
    select: { chain: { select: { hash: true } } },
  });
  const votedHashes = new Set(votedRows.map((vote) => vote.chain.hash));
  const recentNodeIds = mode === "new"
    ? (await prisma.node.findMany({
      select: { id: true },
      orderBy: { createdAt: "desc" },
      take: RECENT_NODE_LIMIT,
    })).map((node) => node.id)
    : undefined;

  const attempts = isExploratoryMode(mode) ? EXPLORATORY_RETRY_COUNT + 1 : 1;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const candidate = await sampleChainInternal(graph, mode, votedHashes, recentNodeIds);
    if (candidate.nodes.length === 0) continue;
    if (!isExploratoryMode(mode) || candidate.qualityScore >= EXPLORATORY_QUALITY_FLOOR) {
      const servedIds = candidate.nodes.map((entry) => entry.node.id);
      await recordServe(servedIds);
      bumpServeCountOnGraph(graph, servedIds);
      return candidate;
    }
  }

  if (mode !== "hot") {
    const hotCandidate = await sampleChainInternal(graph, "hot", votedHashes);
    if (hotCandidate.nodes.length > 0) {
      const servedIds = hotCandidate.nodes.map((entry) => entry.node.id);
      await recordServe(servedIds);
      bumpServeCountOnGraph(graph, servedIds);
      return hotCandidate;
    }
  }

  return getBestOfFallback(sessionId);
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
  const edgeSignalMap = await buildEdgeSignalMap(nodeIds);

  return {
    id: chain.id,
    hash: chain.hash,
    totalScore: chain.totalScore,
    geoMeanScore: chain.geoMeanScore,
    lengthBucket: chain.lengthBucket,
    loopBackToNodeId: chain.loopBackToNodeId,
    nodes: chain.chainNodes.map((cn) => ({
      ...toChainNodeEntry(nodeIds, cn.position, cn.node, edgeSignalMap),
    })),
    userVote: null,
    createdAt: chain.createdAt.toISOString(),
  };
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
  const deltas = distributeCredit(
    nodeIds,
    value,
    DEFAULT_SCORING_CONFIG.creditPerVote,
  );
  const dirtyAt = new Date();

  const result = await prisma.$transaction(async (tx) => {
    let chain = chainId
      ? await tx.chain.findUnique({ where: { id: chainId } })
      : await tx.chain.findUnique({ where: { hash } });

    if (!chain) {
      const dbNodes = await tx.node.findMany({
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

      try {
        chain = await tx.chain.create({
          data: {
            hash,
            fullText: textParts.join(" ") || null,
            lengthBucket,
            chainNodes: {
              create: nodeIds.map((nodeId, index) => ({ nodeId, position: index })),
            },
          },
        });
      } catch (error) {
        if (!isUniqueConstraintError(error)) {
          throw error;
        }

        chain = await tx.chain.findUnique({ where: { hash } });
      }
    }

    if (!chain) {
      throw new Error(`Failed to resolve chain for hash ${hash}`);
    }

    try {
      await tx.vote.create({
        data: { sessionId, chainId: chain.id, value },
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw createChainAlreadyVotedError(chain.id);
      }
      throw error;
    }

    const updatedChain = await tx.chain.update({
      where: { id: chain.id },
      data: { totalScore: { increment: value } },
      select: { id: true, totalScore: true },
    });

    if (deltas.length > 0) {
      await Promise.all(
        deltas.map((delta) =>
          tx.edge.updateMany({
            where: { parentId: delta.parentId, childId: delta.childId },
            data: {
              creditScore: { increment: delta.creditDelta },
              voteCount: { increment: 1 },
              netScore: { increment: value },
            },
          }),
        ),
      );
    }

    await tx.node.updateMany({
      where: { id: { in: nodeIds } },
      data: { layoutDirtyAt: dirtyAt },
    });

    return updatedChain;
  });

  invalidateGraphCache();

  return { chainId: result.id, totalScore: result.totalScore, userVote: value };
}
