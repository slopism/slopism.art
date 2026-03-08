import { distributeCredit, sampleCandidates, type FeedMode } from "@slopism/graph";
import { prisma } from "../src/index";
import {
  applyCuratorFeedback,
  buildCurators,
  chooseCandidateForCurator,
  chooseCurator,
} from "./sim-curators";
import {
  chainHashFor,
  edgeKey,
  ensureChainByHash,
  isUniqueConstraintError,
  loadGraphSnapshot,
  type SnapshotEdgeInfo,
} from "./sim-vote-lib";
import { createRng, parseNumberArg, parseStringArg } from "./sim-support";

type Config = {
  votes: number;
  candidateCount: number;
  sessionPool: number;
  recentNodeLimit: number;
  qualityFloorRatio: number;
  topKPool: number;
  refreshEvery: number;
  seed: string;
  curatorSeed: string;
  modes: FeedMode[];
  creditPerVote: number;
};

type SimpleCandidate = {
  nodeIds: string[];
  qualityScore: number;
};

function parseModesArg(args: string[]): FeedMode[] {
  const raw = parseStringArg(args, "modes", "SIM_VOTE_MODES", "hot,new,hot,random");
  const modes = raw
    .split(",")
    .map((mode) => mode.trim().toLowerCase())
    .filter((mode): mode is FeedMode => mode === "hot" || mode === "new" || mode === "random");

  return modes.length > 0 ? modes : ["hot", "new", "hot", "random"];
}

function readConfig(args: string[]): Config {
  return {
    votes: Math.max(1, Math.floor(parseNumberArg(args, "votes", "SIM_VOTE_VOTES", 400))),
    candidateCount: Math.max(
      5,
      Math.floor(parseNumberArg(args, "candidate-count", "SIM_VOTE_CANDIDATE_COUNT", 80)),
    ),
    sessionPool: Math.max(
      1,
      Math.floor(parseNumberArg(args, "session-pool", "SIM_VOTE_SESSION_POOL", 12)),
    ),
    recentNodeLimit: Math.max(
      1,
      Math.floor(parseNumberArg(args, "recent-node-limit", "SIM_VOTE_RECENT_NODE_LIMIT", 50)),
    ),
    qualityFloorRatio: Math.min(
      1,
      Math.max(
        0,
        parseNumberArg(args, "quality-floor-ratio", "SIM_VOTE_QUALITY_FLOOR_RATIO", 0.94),
      ),
    ),
    topKPool: Math.max(
      1,
      Math.floor(parseNumberArg(args, "top-k-pool", "SIM_VOTE_TOP_K_POOL", 4)),
    ),
    refreshEvery: Math.max(
      1,
      Math.floor(parseNumberArg(args, "refresh-every", "SIM_VOTE_REFRESH_EVERY", 10)),
    ),
    seed: parseStringArg(args, "seed", "SIM_VOTE_SEED", "sim-vote"),
    curatorSeed: parseStringArg(args, "curator-seed", "SIM_VOTE_CURATOR_SEED", "sim-curators"),
    modes: parseModesArg(args),
    creditPerVote: Math.max(
      0.01,
      parseNumberArg(args, "credit-per-vote", "SIM_VOTE_CREDIT_PER_VOTE", 5),
    ),
  };
}

function pickPreferredCandidates(candidates: SimpleCandidate[], cfg: Config): SimpleCandidate[] {
  if (candidates.length === 0) return [];

  const best = candidates[0];
  const qualityFloor = best.qualityScore * cfg.qualityFloorRatio;
  const pool = candidates.filter((candidate) => candidate.qualityScore >= qualityFloor);
  return [...pool].sort((a, b) => b.qualityScore - a.qualityScore);
}

function incrementServeCounts(nodeIds: string[], snapshot: Awaited<ReturnType<typeof loadGraphSnapshot>>): void {
  for (const nodeId of nodeIds) {
    const node = snapshot.nodeInfoById.get(nodeId);
    if (node) {
      node.serveCount += 1;
    }
  }
}

function applyVoteToSnapshot(
  nodeIds: string[],
  value: 1 | -1,
  deltas: { parentId: string; childId: string; creditDelta: number }[],
  snapshot: Awaited<ReturnType<typeof loadGraphSnapshot>>,
): void {
  for (const delta of deltas) {
    const key = edgeKey(delta.parentId, delta.childId);
    const existing = snapshot.edgeInfoByKey.get(key);
    if (existing) {
      existing.creditScore += delta.creditDelta;
      existing.voteCount += 1;
      existing.netScore += value;
      continue;
    }

    const created: SnapshotEdgeInfo = {
      parentId: delta.parentId,
      childId: delta.childId,
      creditScore: delta.creditDelta,
      voteCount: 1,
      netScore: value,
    };
    snapshot.edgeInfoByKey.set(key, created);
  }
}

async function main() {
  const cfg = readConfig(process.argv.slice(2));
  const rng = createRng(cfg.seed);
  const sessionIds = Array.from({ length: cfg.sessionPool }, (_, index) =>
    `sim_session_${index.toString().padStart(4, "0")}`,
  );
  const chainCache = new Map<string, { id: string; totalScore: number }>();

  let graphSnapshot = await loadGraphSnapshot(cfg.recentNodeLimit);
  const curators = buildCurators(sessionIds, graphSnapshot, cfg.curatorSeed);
  let applied = 0;
  let duplicate = 0;
  let empty = 0;
  let upvotes = 0;
  let downvotes = 0;

  for (let voteIndex = 0; voteIndex < cfg.votes; voteIndex++) {
    if (voteIndex > 0 && voteIndex % cfg.refreshEvery === 0) {
      graphSnapshot = await loadGraphSnapshot(cfg.recentNodeLimit);
    }

    const mode = cfg.modes[voteIndex % cfg.modes.length];
    const candidates = sampleCandidates(
      graphSnapshot.graph,
      {
        weights: {
          coherence: 0.3,
          surprise: 0.2,
          arc: 0.2,
          clusterDiversity: 0.15,
          agentMix: 0.15,
        },
        maxWalkLength: 15,
        creditPerVote: cfg.creditPerVote,
      },
      {
        mode,
        candidateCount: cfg.candidateCount,
        recentNodeIds: mode === "new" ? graphSnapshot.recentNodeIds : undefined,
      },
    );

    const ranked = pickPreferredCandidates(candidates, cfg);
    if (ranked.length === 0) {
      empty += 1;
      continue;
    }

    const curator = chooseCurator(curators, rng);
    const selected = chooseCandidateForCurator(
      ranked.slice(0, Math.min(cfg.topKPool, ranked.length)),
      curator,
      graphSnapshot,
      rng,
    );

    if (!selected) {
      empty += 1;
      continue;
    }

    const nodeIds = selected.candidate.nodeIds;
    await prisma.node.updateMany({
      where: { id: { in: nodeIds } },
      data: {
        serveCount: { increment: 1 },
      },
    });
    incrementServeCounts(nodeIds, graphSnapshot);

    const chainHash = chainHashFor(nodeIds);
    const chain = await ensureChainByHash(chainHash, nodeIds, chainCache);
    const deltas = distributeCredit(nodeIds, selected.voteValue, cfg.creditPerVote);
    const now = new Date();

    try {
      const updatedChain = await prisma.$transaction(async (tx) => {
        await tx.vote.create({
          data: {
            sessionId: curator.sessionId,
            chainId: chain.id,
            value: selected.voteValue,
          },
        });

        const updated = await tx.chain.update({
          where: { id: chain.id },
          data: { totalScore: { increment: selected.voteValue } },
          select: { totalScore: true },
        });

        if (deltas.length > 0) {
          await Promise.all(
            deltas.map((delta) =>
              tx.edge.updateMany({
                where: {
                  parentId: delta.parentId,
                  childId: delta.childId,
                },
                data: {
                  creditScore: { increment: delta.creditDelta },
                  voteCount: { increment: 1 },
                  netScore: { increment: selected.voteValue },
                },
              })
            ),
          );
        }

        await tx.node.updateMany({
          where: { id: { in: nodeIds } },
          data: {
            layoutDirtyAt: now,
          },
        });

        return updated;
      });

      chain.totalScore = updatedChain.totalScore;
      applyCuratorFeedback(curator, nodeIds, selected.voteValue, graphSnapshot);
      applyVoteToSnapshot(nodeIds, selected.voteValue, deltas, graphSnapshot);
      applied += 1;
      if (selected.voteValue === 1) upvotes += 1;
      else downvotes += 1;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        duplicate += 1;
        continue;
      }
      throw error;
    }

    if ((voteIndex + 1) % 50 === 0 || voteIndex === cfg.votes - 1) {
      console.log(
        `[vote ${voteIndex + 1}/${cfg.votes}] applied=${applied} up=${upvotes} down=${downvotes} dup=${duplicate} empty=${empty}`,
      );
    }
  }

  console.log("=== Vote Simulation Complete ===");
  console.log({
    seed: cfg.seed,
    applied,
    duplicate,
    empty,
    upvotes,
    downvotes,
    totalVotesAttempted: cfg.votes,
    modes: cfg.modes,
    creditPerVote: cfg.creditPerVote,
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
