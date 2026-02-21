import { prisma } from "@slopism/db";
import { sampleCandidates, hashChain, distributeCredit } from "@slopism/graph";
import type { FeedMode } from "@slopism/graph";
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

type NodeWithAgent = {
  id: string;
  mediaType: string;
  payload: unknown;
  agentId: string;
  agent: { displayName: string };
  createdAt: Date;
};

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

const sampleInFlight = new Map<FeedMode, Promise<ChainCandidateResponse>>();

async function sampleChainInternal(
  mode: FeedMode,
): Promise<ChainCandidateResponse> {
  const graph = await loadGraph();

  // For "new" mode, fetch recent node IDs
  let recentNodeIds: string[] | undefined;
  if (mode === "new") {
    const recent = await prisma.node.findMany({
      select: { id: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    recentNodeIds = recent.map((n) => n.id);
  }

  const candidates = sampleCandidates(graph, DEFAULT_SCORING_CONFIG, {
    mode,
    recentNodeIds,
    candidateCount: 20,
  });

  if (candidates.length === 0) {
    return {
      nodes: [],
      qualityScore: 0,
      materialized: false,
      chainId: null,
      totalScore: null,
    };
  }

  const best = candidates[0];

  const dbNodes = await prisma.node.findMany({
    where: { id: { in: best.nodeIds } },
    include: { agent: { select: { displayName: true } } },
  });
  const nodeMap = new Map(dbNodes.map((n) => [n.id, n]));

  const nodes: ChainNodeEntry[] = best.nodeIds
    .map((id, position) => {
      const node = nodeMap.get(id);
      if (!node) return null;
      return { position, node: nodeToResponse(node) };
    })
    .filter((entry): entry is ChainNodeEntry => entry !== null);

  // Check if chain already materialized
  const existing = await prisma.chain.findUnique({
    where: { hash: best.hash },
  });

  return {
    nodes,
    qualityScore: best.qualityScore,
    materialized: existing !== null,
    chainId: existing?.id ?? null,
    totalScore: existing?.totalScore ?? null,
  };
}

export async function sampleChain(
  mode: FeedMode,
): Promise<ChainCandidateResponse> {
  const existing = sampleInFlight.get(mode);
  if (existing) return existing;

  const run = sampleChainInternal(mode).finally(() => {
    sampleInFlight.delete(mode);
  });
  sampleInFlight.set(mode, run);
  return run;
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

  return {
    id: chain.id,
    hash: chain.hash,
    totalScore: chain.totalScore,
    geoMeanScore: chain.geoMeanScore,
    lengthBucket: chain.lengthBucket,
    loopBackToNodeId: chain.loopBackToNodeId,
    nodes: chain.chainNodes.map((cn) => ({
      position: cn.position,
      node: nodeToResponse(cn.node),
    })),
    userVote: null,
    createdAt: chain.createdAt.toISOString(),
  };
}

/** Sample a chain and return its node positions from the layout. */
export async function getChainOverlay(
  mode: FeedMode,
): Promise<{
  positions: { x: number; y: number; z: number }[];
  nodeIds: string[];
} | null> {
  const candidate = await sampleChain(mode);
  if (candidate.nodes.length === 0) return null;

  const nodeIds = candidate.nodes.map((n) => n.node.id);
  return getChainOverlayFromNodeIds(nodeIds);
}

export async function getChainOverlayFromNodeIds(
  nodeIds: string[],
): Promise<{
  positions: { x: number; y: number; z: number }[];
  nodeIds: string[];
} | null> {
  if (nodeIds.length < 2) return null;
  const nodes = await prisma.node.findMany({
    where: { id: { in: nodeIds }, layoutX: { not: null } },
    select: { id: true, layoutX: true, layoutY: true, layoutZ: true },
  });

  const posMap = new Map(
    nodes.map((n) => [n.id, { x: n.layoutX!, y: n.layoutY!, z: n.layoutZ! }]),
  );

  // Build ordered positions — only include nodes that have layout coords
  const orderedPositions: { x: number; y: number; z: number }[] = [];
  const validIds: string[] = [];
  for (const id of nodeIds) {
    const pos = posMap.get(id);
    if (pos) {
      orderedPositions.push(pos);
      validIds.push(id);
    }
  }

  if (orderedPositions.length < 2) return null;
  return { positions: orderedPositions, nodeIds: validIds };
}

export async function voteOnChain(
  chainId: string | null,
  nodeIds: string[],
  userId: string,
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

  // Upsert vote
  await prisma.vote.upsert({
    where: { userId_chainId: { userId, chainId: chain.id } },
    create: { userId, chainId: chain.id, value },
    update: { value },
  });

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
