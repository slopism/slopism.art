import type Graph from "graphology";

/** Compute total credit per node. Shared by hot and frontier modes. */
function computeNodeCredits(graph: Graph): Map<string, number> {
  const credits = new Map<string, number>();
  graph.forEachNode((nodeId) => {
    let totalCredit = 0;
    graph.forEachEdge(nodeId, (_edge, attrs) => {
      totalCredit += (attrs.creditScore as number) || 0;
    });
    credits.set(nodeId, totalCredit);
  });
  return credits;
}

export function hotStartNode(graph: Graph): string {
  const credits = computeNodeCredits(graph);
  if (credits.size === 0) throw new Error("Graph has no nodes");

  let totalWeight = 0;
  for (const credit of credits.values()) {
    if (credit > 0) totalWeight += credit;
  }

  if (totalWeight === 0) {
    const nodes = graph.nodes();
    return nodes[Math.floor(Math.random() * nodes.length)];
  }

  let r = Math.random() * totalWeight;
  for (const [id, credit] of credits) {
    if (credit > 0) {
      r -= credit;
      if (r <= 0) return id;
    }
  }

  return graph.nodes()[graph.order - 1];
}

export function newStartNode(graph: Graph, recentNodeIds: string[]): string {
  const valid = recentNodeIds.filter((id) => graph.hasNode(id));

  if (valid.length === 0) {
    return randomStartNode(graph);
  }

  return valid[Math.floor(Math.random() * valid.length)];
}

export function randomStartNode(graph: Graph): string {
  const nodes = graph.nodes();
  if (nodes.length === 0) throw new Error("Graph has no nodes");
  return nodes[Math.floor(Math.random() * nodes.length)];
}

export function frontierStartNode(graph: Graph): string {
  const credits = computeNodeCredits(graph);
  if (credits.size === 0) throw new Error("Graph has no nodes");

  let minCredit = Infinity;
  let candidates: string[] = [];

  for (const [nodeId, credit] of credits) {
    if (credit < minCredit) {
      minCredit = credit;
      candidates = [nodeId];
    } else if (credit === minCredit) {
      candidates.push(nodeId);
    }
  }

  return candidates[Math.floor(Math.random() * candidates.length)];
}
