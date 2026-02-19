import { prisma } from "../plugins/db.js";

export interface DirtyNode {
  id: string;
  layoutX: number | null;
  layoutY: number | null;
  layoutZ: number | null;
  parentEdges: { id: string; parentId: string; creditScore: number }[];
  childEdges: { id: string; childId: string; creditScore: number }[];
}

export interface NeighborhoodNode {
  id: string;
  layoutX: number | null;
  layoutY: number | null;
  layoutZ: number | null;
}

export interface NeighborhoodEdge {
  id: string;
  parentId: string;
  childId: string;
  creditScore: number;
}

export interface Neighborhood {
  nodes: NeighborhoodNode[];
  edges: NeighborhoodEdge[];
}

export interface PositionUpdate {
  id: string;
  x: number;
  y: number;
  z: number;
}

const edgeSelect = {
  id: true,
  parentId: true,
  childId: true,
  creditScore: true,
} as const;

/** Fetch nodes where layoutDirtyAt is set, up to `limit`. */
export async function fetchDirtyNodes(limit: number): Promise<DirtyNode[]> {
  const rows = await prisma.node.findMany({
    where: { layoutDirtyAt: { not: null } },
    take: limit,
    orderBy: { layoutDirtyAt: "asc" },
    select: {
      id: true,
      layoutX: true,
      layoutY: true,
      layoutZ: true,
      parentEdges: { select: edgeSelect },
      childEdges: { select: edgeSelect },
    },
  });
  return rows;
}

/** Get a node and its N-hop neighborhood (nodes + edges). */
export async function fetchNeighborhood(
  nodeId: string,
  hops: number,
): Promise<Neighborhood> {
  const visited = new Set<string>();
  let frontier = [nodeId];

  const allEdges = new Map<string, NeighborhoodEdge>();

  for (let hop = 0; hop <= hops && frontier.length > 0; hop++) {
    const newFrontier: string[] = [];

    const nodes = await prisma.node.findMany({
      where: { id: { in: frontier } },
      select: {
        id: true,
        layoutX: true,
        layoutY: true,
        layoutZ: true,
        parentEdges: { select: edgeSelect },
        childEdges: { select: edgeSelect },
      },
    });

    for (const node of nodes) {
      visited.add(node.id);

      for (const edge of node.parentEdges) {
        allEdges.set(edge.id, edge);
        if (!visited.has(edge.parentId)) newFrontier.push(edge.parentId);
      }

      for (const edge of node.childEdges) {
        allEdges.set(edge.id, edge);
        if (!visited.has(edge.childId)) newFrontier.push(edge.childId);
      }
    }

    frontier = [...new Set(newFrontier)];
  }

  // Fetch final positions for all visited nodes
  const allNodes = await prisma.node.findMany({
    where: { id: { in: [...visited] } },
    select: { id: true, layoutX: true, layoutY: true, layoutZ: true },
  });

  return {
    nodes: allNodes,
    edges: [...allEdges.values()],
  };
}

/** Batch update positions, set layoutUpdatedAt, clear layoutDirtyAt. */
export async function writePositions(
  updates: PositionUpdate[],
): Promise<void> {
  const now = new Date();

  await prisma.$transaction(
    updates.map((u) =>
      prisma.node.update({
        where: { id: u.id },
        data: {
          layoutX: u.x,
          layoutY: u.y,
          layoutZ: u.z,
          layoutUpdatedAt: now,
          layoutDirtyAt: null,
        },
      }),
    ),
  );
}

/**
 * Bulk-clear dirty flags for nodes that already have positions.
 * Sets layoutUpdatedAt so octree maintenance picks them up.
 * Returns the number of nodes cleared.
 */
export async function bulkClearDirtyFlags(): Promise<number> {
  const now = new Date();
  const result = await prisma.node.updateMany({
    where: {
      layoutDirtyAt: { not: null },
      layoutX: { not: null },
      layoutY: { not: null },
      layoutZ: { not: null },
    },
    data: {
      layoutDirtyAt: null,
      layoutUpdatedAt: now,
    },
  });
  return result.count;
}
