import { prisma } from "../src/index";
import {
  buildGraph,
  hashChain,
  type ChainCandidate,
  type FeedMode,
  type GraphEdge,
  type GraphNode,
  type ScoringConfig,
} from "@slopism/graph";

type LengthBucket = "micro" | "short" | "medium" | "long";

export type Config = {
  minutes: number;
  votesPerSecond: number;
  tickMs: number;
  candidateCount: number;
  modes: FeedMode[];
  upvoteRatio: number;
  sessionPool: number;
  refreshGraphMs: number;
  recentNodeLimit: number;
  minPreferredChainLength: number;
  qualityFloorRatio: number;
  runPrefix: string;
  topKPool: number;
  creditPerVote: number;
};

export type ChainCacheEntry = {
  id: string;
  totalScore: number;
};

export type TickStats = {
  attempted: number;
  applied: number;
  duplicate: number;
  noCandidate: number;
  upvotes: number;
  downvotes: number;
};

export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  weights: {
    coherence: 0.3,
    surprise: 0.2,
    arc: 0.2,
    clusterDiversity: 0.15,
    agentMix: 0.15,
  },
  maxWalkLength: 15,
  creditPerVote: 1,
};

function parseNumberArg(
  args: string[],
  name: string,
  envName: string,
  fallback: number,
): number {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (fromArg) {
    const raw = fromArg.split("=")[1];
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) return parsed;
  }

  const fromEnv = process.env[envName];
  if (fromEnv) {
    const parsed = Number(fromEnv);
    if (Number.isFinite(parsed)) return parsed;
  }

  return fallback;
}

function parseStringArg(
  args: string[],
  name: string,
  envName: string,
  fallback: string,
): string {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (fromArg) return fromArg.split("=")[1] ?? fallback;
  return process.env[envName] ?? fallback;
}

function parseModesArg(args: string[]): FeedMode[] {
  const raw = parseStringArg(
    args,
    "modes",
    "VOTE_PROGRESSIVE_MODES",
    "random,hot,new",
  );

  const parsed = raw
    .split(",")
    .map((m) => m.trim().toLowerCase())
    .filter(
      (m): m is FeedMode =>
        m === "random" || m === "hot" || m === "new",
    );

  return parsed.length > 0 ? parsed : ["random"];
}

export function readConfig(args: string[]): Config {
  const minutes = Math.max(
    1 / 60,
    parseNumberArg(args, "minutes", "VOTE_PROGRESSIVE_MINUTES", 10),
  );
  const votesPerSecond = Math.max(
    1,
    parseNumberArg(args, "votes-per-second", "VOTE_PROGRESSIVE_VOTES_PER_SECOND", 20),
  );
  const tickMs = Math.max(
    100,
    Math.floor(parseNumberArg(args, "tick-ms", "VOTE_PROGRESSIVE_TICK_MS", 1000)),
  );
  const candidateCount = Math.max(
    5,
    Math.floor(
      parseNumberArg(
        args,
        "candidate-count",
        "VOTE_PROGRESSIVE_CANDIDATE_COUNT",
        80,
      ),
    ),
  );
  const upvoteRatio = Math.min(
    1,
    Math.max(
      0,
      parseNumberArg(args, "upvote-ratio", "VOTE_PROGRESSIVE_UPVOTE_RATIO", 0.6),
    ),
  );
  const sessionPool = Math.max(
    0,
    Math.floor(
      parseNumberArg(args, "session-pool", "VOTE_PROGRESSIVE_SESSION_POOL", 0),
    ),
  );
  const refreshGraphMs = Math.max(
    500,
    Math.floor(
      parseNumberArg(
        args,
        "refresh-graph-ms",
        "VOTE_PROGRESSIVE_REFRESH_GRAPH_MS",
        5000,
      ),
    ),
  );
  const recentNodeLimit = Math.max(
    1,
    Math.floor(
      parseNumberArg(
        args,
        "recent-node-limit",
        "VOTE_PROGRESSIVE_RECENT_NODE_LIMIT",
        50,
      ),
    ),
  );
  const minPreferredChainLength = Math.max(
    2,
    Math.floor(
      parseNumberArg(
        args,
        "min-preferred-chain-length",
        "VOTE_PROGRESSIVE_MIN_PREFERRED_CHAIN_LENGTH",
        6,
      ),
    ),
  );
  const qualityFloorRatio = Math.min(
    1,
    Math.max(
      0,
      parseNumberArg(
        args,
        "quality-floor-ratio",
        "VOTE_PROGRESSIVE_QUALITY_FLOOR_RATIO",
        0.88,
      ),
    ),
  );
  const topKPool = Math.max(
    1,
    Math.floor(parseNumberArg(args, "top-k-pool", "VOTE_PROGRESSIVE_TOP_K_POOL", 5)),
  );
  const creditPerVote = Math.max(
    0.01,
    parseNumberArg(args, "credit-per-vote", "VOTE_PROGRESSIVE_CREDIT_PER_VOTE", 1),
  );

  const runPrefix = parseStringArg(
    args,
    "prefix",
    "VOTE_PROGRESSIVE_PREFIX",
    `vote_${Date.now().toString(36)}`,
  );

  return {
    minutes,
    votesPerSecond,
    tickMs,
    candidateCount,
    modes: parseModesArg(args),
    upvoteRatio,
    sessionPool,
    refreshGraphMs,
    recentNodeLimit,
    minPreferredChainLength,
    qualityFloorRatio,
    runPrefix,
    topKPool,
    creditPerVote,
  };
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function pickMode(modes: FeedMode[]): FeedMode {
  return modes[Math.floor(Math.random() * modes.length)];
}

export function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const maybeCode = (error as { code?: unknown }).code;
  return maybeCode === "P2002";
}

function lengthBucketFor(size: number): LengthBucket {
  if (size <= 3) return "micro";
  if (size <= 7) return "short";
  if (size <= 15) return "medium";
  return "long";
}

export function rankPreferredCandidates(
  candidates: ChainCandidate[],
  cfg: Config,
): ChainCandidate[] {
  if (candidates.length === 0) return [];

  const best = candidates[0];
  const qualityFloor = best.qualityScore * cfg.qualityFloorRatio;
  const nearBest = candidates.filter((candidate) => candidate.qualityScore >= qualityFloor);
  const preferred = nearBest.filter(
    (candidate) => candidate.nodeIds.length >= cfg.minPreferredChainLength,
  );
  const pool = preferred.length > 0 ? preferred : nearBest;

  return [...pool].sort((a, b) => {
    if (b.nodeIds.length !== a.nodeIds.length) {
      return b.nodeIds.length - a.nodeIds.length;
    }
    return b.qualityScore - a.qualityScore;
  });
}

export async function loadGraphSnapshot(recentNodeLimit: number) {
  const [dbNodes, dbEdges, recentRows] = await Promise.all([
    prisma.node.findMany({
      select: { id: true, agentId: true, clusterId: true, serveCount: true },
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

  const nodes: GraphNode[] = dbNodes.map((n) => ({
    id: n.id,
    agentId: n.agentId,
    clusterId: n.clusterId,
    serveCount: n.serveCount,
  }));
  const edges: GraphEdge[] = dbEdges.map((e) => ({
    parentId: e.parentId,
    childId: e.childId,
    creditScore: e.creditScore,
    voteCount: e.voteCount,
    netScore: e.netScore,
  }));

  return {
    graph: buildGraph(nodes, edges),
    recentNodeIds: recentRows.map((n) => n.id),
    nodeCount: nodes.length,
    edgeCount: edges.length,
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
    const payloadMap = new Map(dbNodes.map((n) => [n.id, n.payload]));

    const textParts: string[] = [];
    for (const id of nodeIds) {
      const payload = payloadMap.get(id);
      if (payload && typeof payload === "object" && payload !== null && "text" in payload) {
        textParts.push(String((payload as { text: string }).text));
      }
    }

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

export function getSessionId(
  cfg: Config,
  sessions: string[],
  voteIndex: number,
): string {
  if (sessions.length === 0) {
    return `${cfg.runPrefix}_sid_${voteIndex.toString().padStart(9, "0")}`;
  }
  return sessions[Math.floor(Math.random() * sessions.length)];
}

export function chainHashFor(nodeIds: string[]): string {
  return hashChain(nodeIds);
}
