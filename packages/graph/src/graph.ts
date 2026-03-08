import Graph from "graphology";
import type { GraphNode, GraphEdge } from "./types";

export function buildGraph(nodes: GraphNode[], edges: GraphEdge[]): Graph {
  const graph = new Graph({ type: "directed", allowSelfLoops: false });

  for (const node of nodes) {
    graph.addNode(node.id, {
      ...node,
      serveCount: node.serveCount ?? 0,
    });
  }

  for (const edge of edges) {
    graph.addEdge(edge.parentId, edge.childId, {
      ...edge,
      voteCount: edge.voteCount ?? 0,
      netScore: edge.netScore ?? 0,
    });
  }

  return graph;
}
