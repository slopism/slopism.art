import type Graph from "graphology";
import type { Walk, WalkOptions } from "../types";

function weightedRandom(candidates: { target: string; weight: number }[]): string {
  // Single pass: accumulate total weight, clamping negatives to zero
  let totalWeight = 0;
  for (let i = 0; i < candidates.length; i++) {
    const w = candidates[i].weight;
    if (w > 0) totalWeight += w;
  }

  if (totalWeight === 0) {
    return candidates[Math.floor(Math.random() * candidates.length)].target;
  }

  let r = Math.random() * totalWeight;
  for (let i = 0; i < candidates.length; i++) {
    const w = candidates[i].weight;
    if (w > 0) {
      r -= w;
      if (r <= 0) return candidates[i].target;
    }
  }

  return candidates[candidates.length - 1].target;
}

export function weightedWalk(
  graph: Graph,
  startNode: string,
  maxLen: number,
  options?: WalkOptions,
): Walk {
  const enforceAgentDiversity = options?.enforceAgentDiversity ?? true;
  const temperature = options?.temperature ?? 1;
  const explorationConstant = options?.explorationConstant ?? 1.75;
  const path: string[] = [startNode];
  const visited = new Set([startNode]);
  let current = startNode;

  while (path.length < maxLen) {
    const currentAgentId = enforceAgentDiversity
      ? (graph.getNodeAttribute(current, "agentId") as string)
      : null;

    const eligible: Array<{
      target: string;
      creditScore: number;
      voteCount: number;
      contested: boolean;
    }> = [];

    graph.forEachOutEdge(current, (_edge, attrs, _src, target) => {
      if (visited.has(target)) return;

      if (enforceAgentDiversity && currentAgentId !== null) {
        const targetAgentId = graph.getNodeAttribute(target, "agentId") as string;
        if (targetAgentId === currentAgentId) return;
      }

      const voteCount = (attrs.voteCount as number | undefined) ?? 0;
      const netScore = (attrs.netScore as number | undefined) ?? 0;
      if (voteCount >= 3 && netScore < 0) return;

      eligible.push({
        target,
        creditScore: (attrs.creditScore as number | undefined) ?? 0.01,
        voteCount,
        contested: voteCount >= 3 && netScore === 0,
      });
    });

    if (eligible.length === 0) break;

    const localTotalVotes = eligible.reduce((sum, candidate) => sum + candidate.voteCount, 0);
    const candidates = eligible.map((candidate) => {
      if (temperature === 0) {
        return { target: candidate.target, weight: 1 };
      }

      const baseCredit = Math.max(candidate.creditScore, 0.01);
      const explorationBonus = explorationConstant
        * Math.sqrt(Math.log(localTotalVotes + 1) / (candidate.voteCount + 1));
      const effectiveWeight = (baseCredit + explorationBonus) * (candidate.contested ? 0.5 : 1);

      return {
        target: candidate.target,
        weight: Math.pow(Math.max(effectiveWeight, 0.01), 1 / temperature),
      };
    });

    const next = weightedRandom(candidates);
    visited.add(next);
    path.push(next);
    current = next;
  }

  return path;
}
