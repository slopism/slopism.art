import { Prisma } from "@prisma/client";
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
  layoutDirtyAt: Date | null;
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

type NeighborhoodOptions = {
  spatialNeighborLimit?: number;
  spatialNeighborRadius?: number;
};

export interface PositionUpdate {
  id: string;
  x: number;
  y: number;
  z: number;
}

const COORD_MAX = 1e4;

function isSaneCoord(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value) < COORD_MAX;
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
    where: { layoutDirtyAt: { not: null }, prunedAt: null },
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
  options: NeighborhoodOptions = {},
): Promise<Neighborhood> {
  const visited = new Set<string>();
  let frontier = [nodeId];
  const spatialNeighborLimit = Math.max(0, options.spatialNeighborLimit ?? 0);
  const spatialNeighborRadius = Math.max(0, options.spatialNeighborRadius ?? 0);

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
    select: {
      id: true,
      layoutX: true,
      layoutY: true,
      layoutZ: true,
      layoutDirtyAt: true,
    },
  });

  if (spatialNeighborLimit > 0 && spatialNeighborRadius > 0) {
    const root = allNodes.find((node) => node.id === nodeId);
    if (
      root
      && root.layoutX !== null
      && root.layoutY !== null
      && root.layoutZ !== null
    ) {
      const shell = await prisma.$queryRaw<NeighborhoodNode[]>`
        SELECT "id", "layoutX", "layoutY", "layoutZ", "layoutDirtyAt"
        FROM "Node"
        WHERE "id" NOT IN (${Prisma.join([...visited])})
          AND "prunedAt" IS NULL
          AND "layoutX" IS NOT NULL
          AND "layoutY" IS NOT NULL
          AND "layoutZ" IS NOT NULL
          AND (
            POWER("layoutX" - ${root.layoutX}, 2)
            + POWER("layoutY" - ${root.layoutY}, 2)
            + POWER("layoutZ" - ${root.layoutZ}, 2)
          ) <= ${spatialNeighborRadius ** 2}
        ORDER BY (
          POWER("layoutX" - ${root.layoutX}, 2)
          + POWER("layoutY" - ${root.layoutY}, 2)
          + POWER("layoutZ" - ${root.layoutZ}, 2)
        ) ASC
        LIMIT ${spatialNeighborLimit}
      `;

      for (const node of shell) {
        allNodes.push(node);
      }
    }
  }

  return {
    nodes: dedupeNodes(allNodes),
    edges: [...allEdges.values()],
  };
}

function dedupeNodes(nodes: NeighborhoodNode[]): NeighborhoodNode[] {
  const byId = new Map<string, NeighborhoodNode>();
  for (const node of nodes) {
    byId.set(node.id, node);
  }
  return [...byId.values()];
}

/** Batch update positions, set layoutUpdatedAt, clear layoutDirtyAt. */
export async function writePositions(
  updates: PositionUpdate[],
  options?: {
    clearDirtyForIds?: string[];
  },
): Promise<void> {
  const clearDirtyForIds = [...new Set(options?.clearDirtyForIds ?? [])];
  if (updates.length === 0 && clearDirtyForIds.length === 0) return;
  const now = new Date();
  const saneUpdates = updates.filter((update) =>
    isSaneCoord(update.x)
    && isSaneCoord(update.y)
    && isSaneCoord(update.z)
  );
  if (saneUpdates.length > 0) {
    await prisma.$transaction(
      saneUpdates.map((u) =>
        prisma.node.update({
          where: { id: u.id },
          data: {
            layoutX: u.x,
            layoutY: u.y,
            layoutZ: u.z,
            layoutUpdatedAt: now,
          },
        }),
      ),
    );
  }
  if (clearDirtyForIds.length === 0) return;
  await prisma.node.updateMany({
    where: { id: { in: clearDirtyForIds }, layoutDirtyAt: { not: null } },
    data: {
      layoutDirtyAt: null,
      layoutUpdatedAt: now,
    },
  });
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
      layoutX: { not: null, gt: -COORD_MAX, lt: COORD_MAX },
      layoutY: { not: null, gt: -COORD_MAX, lt: COORD_MAX },
      layoutZ: { not: null, gt: -COORD_MAX, lt: COORD_MAX },
    },
    data: {
      layoutDirtyAt: null,
      layoutUpdatedAt: now,
    },
  });
  return result.count;
}

/**
 * Fetch ALL nodes and edges for a full-graph cold-start simulation.
 * Used when many nodes are unpositioned and need initial layout.
 */
export async function fetchAllNodesAndEdges(): Promise<{
  nodes: { id: string; layoutX: number | null; layoutY: number | null; layoutZ: number | null }[];
  edges: {
    id: string;
    parentId: string;
    childId: string;
    creditScore: number;
    voteCount: number;
    netScore: number;
  }[];
}> {
  const [nodes, edges] = await Promise.all([
    prisma.node.findMany({
      where: { prunedAt: null },
      select: { id: true, layoutX: true, layoutY: true, layoutZ: true },
    }),
    prisma.edge.findMany({
      where: { parent: { prunedAt: null }, child: { prunedAt: null } },
      select: {
        id: true,
        parentId: true,
        childId: true,
        creditScore: true,
        voteCount: true,
        netScore: true,
      },
    }),
  ]);
  return { nodes, edges };
}

/** Count dirty nodes that have no position (need cold start). */
export async function countUnpositionedDirtyNodes(): Promise<number> {
  return prisma.node.count({
    where: {
      layoutDirtyAt: { not: null },
      OR: [
        { layoutX: null },
        { layoutY: null },
        { layoutZ: null },
      ],
    },
  });
}

/**
 * Recover orphaned nodes (invalid positions + clean dirty flag) by re-marking them dirty.
 * This lets the worker recompute their positions in normal passes.
 */
export async function markInvalidPositionsDirty(): Promise<number> {
  const result = await prisma.$executeRaw`
    UPDATE "Node"
    SET "layoutDirtyAt" = NOW()
    WHERE "layoutDirtyAt" IS NULL
      AND (
        "layoutX" IS NULL
        OR "layoutY" IS NULL
        OR "layoutZ" IS NULL
        OR "layoutX" != "layoutX"
        OR "layoutY" != "layoutY"
        OR "layoutZ" != "layoutZ"
        OR "layoutX" = 'Infinity'::float8
        OR "layoutX" = '-Infinity'::float8
        OR "layoutY" = 'Infinity'::float8
        OR "layoutY" = '-Infinity'::float8
        OR "layoutZ" = 'Infinity'::float8
        OR "layoutZ" = '-Infinity'::float8
        OR abs("layoutX") >= ${COORD_MAX}
        OR abs("layoutY") >= ${COORD_MAX}
        OR abs("layoutZ") >= ${COORD_MAX}
      )
  `;
  return Number(result);
}
