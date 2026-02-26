/** Simulation node used by d3-force-3d. */
export interface SimNode {
  [key: string]: unknown;
  id: string;
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  mass: number;
}

/** Simulation link used by d3-force-3d. */
export interface SimLink {
  source: string;
  target: string;
  creditScore: number;
}

/** Input node from DB (positions may be null for new nodes). */
export interface InputNode {
  id: string;
  layoutX: number | null;
  layoutY: number | null;
  layoutZ: number | null;
}

/** Input edge from DB. */
export interface InputEdge {
  id: string;
  parentId: string;
  childId: string;
  creditScore: number;
}

const COORD_MAX = 1e4;

function isSaneCoord(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && Math.abs(value) < COORD_MAX;
}

function hasSanePosition(
  node: InputNode,
): node is InputNode & { layoutX: number; layoutY: number; layoutZ: number } {
  return (
    isSaneCoord(node.layoutX)
    && isSaneCoord(node.layoutY)
    && isSaneCoord(node.layoutZ)
  );
}

/**
 * Compute mass for a node: BASE_MASS + sum(creditScore) of all connected edges.
 * Heavy nodes (popular, many high-scored edges) resist movement.
 */
export function computeMass(
  nodeId: string,
  edges: InputEdge[],
  baseMass: number,
): number {
  let score = 0;
  for (const edge of edges) {
    if (edge.parentId === nodeId || edge.childId === nodeId) {
      score += edge.creditScore;
    }
  }
  return baseMass + score;
}

/**
 * Build simulation nodes and links from raw DB data.
 * New nodes without positions get placed near a connected parent + small random offset.
 */
export function prepareSimData(
  nodes: InputNode[],
  edges: InputEdge[],
  baseMass: number,
): { simNodes: SimNode[]; simLinks: SimLink[] } {
  // Build a set of node IDs for filtering edges
  const nodeIds = new Set(nodes.map((n) => n.id));

  // Find a positioned node to use as anchor for unpositioned nodes
  const positioned = nodes.find((n) => hasSanePosition(n));

  const simNodes: SimNode[] = nodes.map((n) => {
    const mass = computeMass(n.id, edges, baseMass);

    if (hasSanePosition(n)) {
      return { id: n.id, x: n.layoutX, y: n.layoutY, z: n.layoutZ, mass };
    }

    // New node: place near a connected parent or at origin + jitter
    const parentEdge = edges.find(
      (e) => e.childId === n.id && nodeIds.has(e.parentId),
    );
    const parent = parentEdge
      ? nodes.find((p) => p.id === parentEdge.parentId)
      : null;

    const jitter = () => (Math.random() - 0.5) * 10;

    if (parent && hasSanePosition(parent)) {
      return {
        id: n.id,
        x: parent.layoutX + jitter(),
        y: parent.layoutY + jitter(),
        z: parent.layoutZ + jitter(),
        mass,
      };
    }

    if (positioned) {
      return {
        id: n.id,
        x: positioned.layoutX! + jitter(),
        y: positioned.layoutY! + jitter(),
        z: positioned.layoutZ! + jitter(),
        mass,
      };
    }

    return { id: n.id, x: jitter(), y: jitter(), z: jitter(), mass };
  });

  // Only include edges where both endpoints are in the subgraph
  const simLinks: SimLink[] = edges
    .filter((e) => nodeIds.has(e.parentId) && nodeIds.has(e.childId))
    .map((e) => ({
      source: e.parentId,
      target: e.childId,
      creditScore: e.creditScore,
    }));

  return { simNodes, simLinks };
}
