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
  const path: string[] = [startNode];
  const visited = new Set([startNode]);
  let current = startNode;

  while (path.length < maxLen) {
    const currentAgentId = enforceAgentDiversity
      ? (graph.getNodeAttribute(current, "agentId") as string)
      : null;

    const candidates: { target: string; weight: number }[] = [];

    graph.forEachOutEdge(current, (_edge, attrs, _src, target) => {
      if (visited.has(target)) return;

      if (enforceAgentDiversity && currentAgentId !== null) {
        const targetAgentId = graph.getNodeAttribute(target, "agentId") as string;
        if (targetAgentId === currentAgentId) return;
      }

      candidates.push({ target, weight: attrs.creditScore as number });
    });

    if (candidates.length === 0) break;

    const next = weightedRandom(candidates);
    visited.add(next);
    path.push(next);
    current = next;
  }

  return path;
}
