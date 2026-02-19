import type Graph from "graphology";

export function hotStartNode(graph: Graph): string {
  const nodes: { id: string; totalCredit: number }[] = [];

  graph.forEachNode((nodeId) => {
    let totalCredit = 0;
    graph.forEachEdge(nodeId, (_edge, attrs) => {
      totalCredit += (attrs.creditScore as number) || 0;
    });
    nodes.push({ id: nodeId, totalCredit });
  });

  if (nodes.length === 0) throw new Error("Graph has no nodes");

  const totalWeight = nodes.reduce((sum, n) => sum + Math.max(n.totalCredit, 0), 0);

  if (totalWeight === 0) {
    return nodes[Math.floor(Math.random() * nodes.length)].id;
  }

  let r = Math.random() * totalWeight;
  for (const n of nodes) {
    r -= Math.max(n.totalCredit, 0);
    if (r <= 0) return n.id;
  }

  return nodes[nodes.length - 1].id;
}

export function newStartNode(graph: Graph, recentNodeIds: string[]): string {
  const graphNodes = new Set(graph.nodes());
  const valid = recentNodeIds.filter((id) => graphNodes.has(id));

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
  let minCredit = Infinity;
  let candidates: string[] = [];

  graph.forEachNode((nodeId) => {
    let totalCredit = 0;
    graph.forEachEdge(nodeId, (_edge, attrs) => {
      totalCredit += (attrs.creditScore as number) || 0;
    });

    if (totalCredit < minCredit) {
      minCredit = totalCredit;
      candidates = [nodeId];
    } else if (totalCredit === minCredit) {
      candidates.push(nodeId);
    }
  });

  if (candidates.length === 0) throw new Error("Graph has no nodes");

  return candidates[Math.floor(Math.random() * candidates.length)];
}
