import { prisma } from "../src/index";
import { sampleCandidates, distributeCredit, type ScoringConfig } from "@slopism/graph";
import {
  DEFAULT_SCORING_CONFIG,
  readConfig,
  sleep,
  pickMode,
  rankPreferredCandidates,
  loadGraphSnapshot,
  ensureChainByHash,
  getSessionId,
  chainHashFor,
  isUniqueConstraintError,
  type TickStats,
} from "./vote-progressive-lib";

async function main() {
  const cfg = readConfig(process.argv.slice(2));
  const totalVotes = Math.max(1, Math.floor(cfg.minutes * 60 * cfg.votesPerSecond));
  const durationTicks = Math.max(1, Math.floor((cfg.minutes * 60_000) / cfg.tickMs));

  const scoringConfig: ScoringConfig = {
    ...DEFAULT_SCORING_CONFIG,
    creditPerVote: cfg.creditPerVote,
  };

  const sessionIds = Array.from({ length: cfg.sessionPool }, (_, i) =>
    `${cfg.runPrefix}_pool_${i.toString().padStart(6, "0")}`,
  );

  console.log("=== Progressive Vote Simulation ===");
  console.log({
    minutes: cfg.minutes,
    votesPerSecond: cfg.votesPerSecond,
    tickMs: cfg.tickMs,
    durationTicks,
    totalVotes,
    candidateCount: cfg.candidateCount,
    modes: cfg.modes,
    upvoteRatio: cfg.upvoteRatio,
    sessionPool: cfg.sessionPool,
    refreshGraphMs: cfg.refreshGraphMs,
    recentNodeLimit: cfg.recentNodeLimit,
    minPreferredChainLength: cfg.minPreferredChainLength,
    qualityFloorRatio: cfg.qualityFloorRatio,
    topKPool: cfg.topKPool,
    creditPerVote: cfg.creditPerVote,
    runPrefix: cfg.runPrefix,
  });

  let graphSnapshot = await loadGraphSnapshot(cfg.recentNodeLimit);
  let lastGraphRefreshAt = Date.now();
  let voteIndex = 0;
  const startedAt = Date.now();

  const chainCache = new Map<string, { id: string; totalScore: number }>();

  const aggregate: TickStats = {
    attempted: 0,
    applied: 0,
    duplicate: 0,
    noCandidate: 0,
    upvotes: 0,
    downvotes: 0,
  };

  for (let tick = 0; tick < durationTicks; tick++) {
    const tickStart = Date.now();

    if (Date.now() - lastGraphRefreshAt >= cfg.refreshGraphMs) {
      graphSnapshot = await loadGraphSnapshot(cfg.recentNodeLimit);
      lastGraphRefreshAt = Date.now();
    }

    const remainingVotes = totalVotes - aggregate.attempted;
    if (remainingVotes <= 0) break;
    const remainingTicks = durationTicks - tick;
    const votesThisTick = Math.max(1, Math.ceil(remainingVotes / remainingTicks));

    const tickStats: TickStats = {
      attempted: 0,
      applied: 0,
      duplicate: 0,
      noCandidate: 0,
      upvotes: 0,
      downvotes: 0,
    };

    for (let i = 0; i < votesThisTick; i++) {
      const mode = pickMode(cfg.modes);
      const candidates = sampleCandidates(graphSnapshot.graph, scoringConfig, {
        mode,
        candidateCount: cfg.candidateCount,
        recentNodeIds: mode === "new" ? graphSnapshot.recentNodeIds : undefined,
      });

      const ranked = rankPreferredCandidates(candidates, cfg);
      if (ranked.length === 0) {
        tickStats.noCandidate += 1;
        tickStats.attempted += 1;
        continue;
      }

      const poolSize = Math.min(cfg.topKPool, ranked.length);
      const selected = ranked[Math.floor(Math.random() * poolSize)];
      const value: 1 | -1 = Math.random() < cfg.upvoteRatio ? 1 : -1;
      const sessionId = getSessionId(cfg, sessionIds, voteIndex++);
      const chainHash = chainHashFor(selected.nodeIds);

      const chain = await ensureChainByHash(chainHash, selected.nodeIds, chainCache);

      try {
        await prisma.vote.create({
          data: {
            sessionId,
            chainId: chain.id,
            value,
          },
        });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          tickStats.duplicate += 1;
          tickStats.attempted += 1;
          continue;
        }
        throw error;
      }

      const updatedChain = await prisma.chain.update({
        where: { id: chain.id },
        data: { totalScore: { increment: value } },
        select: { totalScore: true },
      });
      chain.totalScore = updatedChain.totalScore;

      const deltas = distributeCredit(selected.nodeIds, value, scoringConfig.creditPerVote);
      if (deltas.length > 0) {
        await prisma.$transaction(
          deltas.map((delta) =>
            prisma.edge.updateMany({
              where: {
                parentId: delta.parentId,
                childId: delta.childId,
              },
              data: {
                creditScore: { increment: delta.creditDelta },
                voteCount: { increment: 1 },
                netScore: { increment: value },
              },
            }),
          ),
        );
      }

      await prisma.node.updateMany({
        where: { id: { in: selected.nodeIds } },
        data: { layoutDirtyAt: new Date() },
      });

      tickStats.applied += 1;
      tickStats.attempted += 1;
      if (value === 1) tickStats.upvotes += 1;
      else tickStats.downvotes += 1;
    }

    aggregate.attempted += tickStats.attempted;
    aggregate.applied += tickStats.applied;
    aggregate.duplicate += tickStats.duplicate;
    aggregate.noCandidate += tickStats.noCandidate;
    aggregate.upvotes += tickStats.upvotes;
    aggregate.downvotes += tickStats.downvotes;

    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(
      `[tick ${tick + 1}/${durationTicks}] attempted=${tickStats.attempted} applied=${tickStats.applied} (+${tickStats.upvotes}/-${tickStats.downvotes}) dup=${tickStats.duplicate} empty=${tickStats.noCandidate} | totals applied=${aggregate.applied}/${totalVotes} elapsed=${elapsedSec}s graph=${graphSnapshot.nodeCount}n/${graphSnapshot.edgeCount}e`,
    );

    const tickElapsed = Date.now() - tickStart;
    const waitMs = cfg.tickMs - tickElapsed;
    if (waitMs > 0) await sleep(waitMs);
  }

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log("=== Vote Simulation Complete ===");
  console.log({
    attempted: aggregate.attempted,
    applied: aggregate.applied,
    upvotes: aggregate.upvotes,
    downvotes: aggregate.downvotes,
    duplicateVotes: aggregate.duplicate,
    noCandidate: aggregate.noCandidate,
    durationSec: elapsed,
    effectiveVotesPerSec:
      Number(elapsed) > 0
        ? Number((aggregate.applied / Number(elapsed)).toFixed(2))
        : 0,
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
