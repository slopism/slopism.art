import type Graph from "graphology";

/** Compute total credit per node. Called once, reused across samples. */
export function computeNodeCredits(graph: Graph): Map<string, number> {
  const credits = new Map<string, number>();
  graph.forEachNode((nodeId) => {
    let totalCredit = 0;
    graph.forEachOutEdge(nodeId, (_edge, attrs) => {
      totalCredit += (attrs.creditScore as number) || 0;
    });
    credits.set(nodeId, totalCredit);
  });
  return credits;
}

export function hotStartNode(graph: Graph, credits: Map<string, number>): string {
  if (credits.size === 0) throw new Error("Graph has no nodes");

  let totalWeight = 0;
  for (const [id, credit] of credits) {
    if (credit <= 0 || graph.outDegree(id) === 0) continue;
    const serveCount = (graph.getNodeAttribute(id, "serveCount") as number | undefined) ?? 0;
    totalWeight += credit / Math.sqrt(serveCount + 1);
  }

  if (totalWeight === 0) {
    const nodes = graph.nodes().filter((id) => graph.outDegree(id) > 0);
    if (nodes.length === 0) return graph.nodes()[0];
    return nodes[Math.floor(Math.random() * nodes.length)];
  }

  let r = Math.random() * totalWeight;
  for (const [id, credit] of credits) {
    if (credit <= 0 || graph.outDegree(id) === 0) continue;
    const serveCount = (graph.getNodeAttribute(id, "serveCount") as number | undefined) ?? 0;
    r -= credit / Math.sqrt(serveCount + 1);
    if (r <= 0) return id;
  }

  return graph.nodes()[graph.order - 1];
}

export function newStartNode(graph: Graph, recentNodeIds: string[]): string {
  const valid = recentNodeIds.filter((id) => graph.hasNode(id) && graph.outDegree(id) > 0);

  if (valid.length === 0) {
    return randomStartNode(graph);
  }

  return valid[Math.floor(Math.random() * valid.length)];
}

export function randomStartNode(graph: Graph): string {
  const allNodes = graph.nodes();
  if (allNodes.length === 0) throw new Error("Graph has no nodes");
  const nodes = allNodes.filter((id) => graph.outDegree(id) > 0);
  if (nodes.length === 0) return allNodes[Math.floor(Math.random() * allNodes.length)];
  return nodes[Math.floor(Math.random() * nodes.length)];
}
