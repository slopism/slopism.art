import Graph from "graphology";
import type { GraphNode, GraphEdge } from "./types";

export function buildGraph(nodes: GraphNode[], edges: GraphEdge[]): Graph {
  const graph = new Graph({ type: "directed", allowSelfLoops: false });

  for (const node of nodes) {
    graph.addNode(node.id, node);
  }

  for (const edge of edges) {
    graph.addEdge(edge.parentId, edge.childId, edge);
  }

  return graph;
}
