import { prisma } from "@slopism/db";
import type { OctreeNode } from "@prisma/client";

export type OctreeNodeResponse = {
  id: string;
  level: number;
  bounds: {
    minX: number;
    minY: number;
    minZ: number;
    maxX: number;
    maxY: number;
    maxZ: number;
  };
  geometricError: number;
  centroid: { x: number; y: number; z: number };
  spread: number;
  nodeCount: number;
  activity: number;
  childIds: string[];
  data: unknown;
};

export type DeltaEventResponse = {
  type: string;
  id: string;
  timestamp: string;
  data: unknown;
};

export type DeltaResponse = {
  events: DeltaEventResponse[];
  octreeInvalidated: string[];
};

function toOctreeNodeResponse(
  node: OctreeNode & { children: { id: string }[] },
): OctreeNodeResponse {
  return {
    id: node.id,
    level: node.level,
    bounds: {
      minX: node.boundMinX,
      minY: node.boundMinY,
      minZ: node.boundMinZ,
      maxX: node.boundMaxX,
      maxY: node.boundMaxY,
      maxZ: node.boundMaxZ,
    },
    geometricError: node.geometricError,
    centroid: {
      x: node.centroidX,
      y: node.centroidY,
      z: node.centroidZ,
    },
    spread: node.spread,
    nodeCount: node.nodeCount,
    activity: node.activity,
    childIds: node.children.map((c) => c.id),
    data: node.data,
  };
}

/** Get the root octree node (level 0). Loaded once on client init. */
export async function getRoot(): Promise<OctreeNodeResponse | null> {
  const root = await prisma.octreeNode.findFirst({
    where: { level: 0 },
    include: { children: { select: { id: true } } },
  });
  if (!root) return null;
  return toOctreeNodeResponse(root);
}

/** Get a single octree node by ID. */
export async function getNode(
  id: string,
): Promise<OctreeNodeResponse | null> {
  const node = await prisma.octreeNode.findUnique({
    where: { id },
    include: { children: { select: { id: true } } },
  });
  if (!node) return null;
  return toOctreeNodeResponse(node);
}

/** Get delta events since a timestamp. */
export async function getDelta(since: Date): Promise<DeltaResponse> {
  // Find octree nodes updated since the given timestamp
  const updatedNodes = await prisma.octreeNode.findMany({
    where: { updatedAt: { gt: since } },
    select: { id: true },
  });

  const octreeInvalidated = updatedNodes.map((n) => n.id);

  // Find graph events (new nodes, edges, position changes)
  const [newNodes, newEdges, movedNodes] = await Promise.all([
    prisma.node.findMany({
      where: { createdAt: { gt: since } },
      select: { id: true, createdAt: true },
      take: 500,
      orderBy: { createdAt: "desc" },
    }),
    prisma.edge.findMany({
      where: { createdAt: { gt: since } },
      select: { id: true, createdAt: true },
      take: 500,
      orderBy: { createdAt: "desc" },
    }),
    prisma.node.findMany({
      where: {
        layoutUpdatedAt: { gt: since },
        layoutX: { not: null },
      },
      select: {
        id: true,
        layoutX: true,
        layoutY: true,
        layoutZ: true,
        layoutUpdatedAt: true,
      },
      take: 500,
      orderBy: { layoutUpdatedAt: "desc" },
    }),
  ]);

  const events: DeltaEventResponse[] = [];

  for (const n of newNodes) {
    events.push({
      type: "node_created",
      id: n.id,
      timestamp: n.createdAt.toISOString(),
      data: null,
    });
  }

  for (const e of newEdges) {
    events.push({
      type: "edge_created",
      id: e.id,
      timestamp: e.createdAt.toISOString(),
      data: null,
    });
  }

  for (const n of movedNodes) {
    events.push({
      type: "position_changed",
      id: n.id,
      timestamp: n.layoutUpdatedAt!.toISOString(),
      data: {
        x: n.layoutX,
        y: n.layoutY,
        z: n.layoutZ,
      },
    });
  }

  return { events, octreeInvalidated };
}
