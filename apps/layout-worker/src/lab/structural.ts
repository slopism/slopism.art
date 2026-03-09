import type { LayoutLabEdge } from "./types.js";

export interface StructuralConfig {
  minVotes: number;
  minNetScore: number;
  edgeFloor: number;
  scaffoldEdgeCredit: number;
  scaffoldMode: "none" | "per-node";
}

export interface SimulationEdge {
  id: string;
  parentId: string;
  childId: string;
  creditScore: number;
}

export const DEFAULT_STRUCTURAL_CONFIG: StructuralConfig = {
  minVotes: 3,
  minNetScore: 1,
  edgeFloor: 0.5,
  scaffoldEdgeCredit: 0.04,
  scaffoldMode: "per-node",
};

export function toSimulationEdges(
  edges: LayoutLabEdge[],
  mode: "all" | "structural",
  nodeIds: Set<string>,
  config: StructuralConfig,
): SimulationEdge[] {
  if (mode === "all") {
    return edges.map((edge) => ({
      id: edge.id,
      parentId: edge.parentId,
      childId: edge.childId,
      creditScore: edge.creditScore,
    }));
  }

  const structural = edges
    .filter((edge) =>
      edge.voteCount >= config.minVotes
      && edge.netScore >= config.minNetScore
      && nodeIds.has(edge.parentId)
      && nodeIds.has(edge.childId)
    )
    .map((edge) => ({
      id: edge.id,
      parentId: edge.parentId,
      childId: edge.childId,
      creditScore: Math.max(edge.creditScore, config.edgeFloor),
    }));

  if (config.scaffoldMode === "none") {
    return structural;
  }

  const coveredNodeIds = new Set<string>();
  for (const edge of structural) {
    coveredNodeIds.add(edge.parentId);
    coveredNodeIds.add(edge.childId);
  }

  const scaffoldByNode = new Map<string, { edge: SimulationEdge; strength: number }>();
  for (const edge of edges) {
    if (!nodeIds.has(edge.parentId) || !nodeIds.has(edge.childId)) continue;

    const candidate = {
      id: edge.id,
      parentId: edge.parentId,
      childId: edge.childId,
      creditScore: config.scaffoldEdgeCredit,
    };
    const strength = Math.max(edge.creditScore, 0);

    for (const nodeId of [edge.parentId, edge.childId]) {
      if (coveredNodeIds.has(nodeId)) continue;
      const existing = scaffoldByNode.get(nodeId);
      if (!existing || strength > existing.strength) {
        scaffoldByNode.set(nodeId, { edge: candidate, strength });
      }
    }
  }

  const combined = new Map<string, SimulationEdge>();
  for (const edge of structural) {
    combined.set(edge.id, edge);
  }
  for (const entry of scaffoldByNode.values()) {
    if (!combined.has(entry.edge.id)) {
      combined.set(entry.edge.id, entry.edge);
    }
  }
  return [...combined.values()];
}
