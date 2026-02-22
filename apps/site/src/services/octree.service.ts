import { prisma } from "@slopism/db";
import type { OctreeNode } from "@prisma/client";

export const OCTREE_LAYERS = ["nodes", "topology", "areas", "topologyHeat"] as const;
export type OctreeLayer = (typeof OCTREE_LAYERS)[number];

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
  layers: OctreeLayer[];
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
  layers: OctreeLayer[],
): OctreeNodeResponse {
  const filtered = filterDataLayers(node.data, layers);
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
    layers,
    data: filtered,
  };
}

function asObject(data: unknown): Record<string, unknown> {
  if (typeof data !== "object" || data === null) return {};
  return data as Record<string, unknown>;
}

function getNodesLayer(data: Record<string, unknown>): unknown {
  const fromNew = data.nodes;
  if (typeof fromNew === "object" && fromNew !== null) {
    return fromNew;
  }
  if ("positions" in data || "isLeaf" in data) {
    return {
      isLeaf: Boolean(data.isLeaf),
      positions: Array.isArray(data.positions) ? data.positions : [],
    };
  }
  return null;
}

function filterDataLayers(data: unknown, layers: OctreeLayer[]): object {
  const input = asObject(data);
  const out: Record<string, unknown> = {};
  const wanted = new Set(layers);

  if (wanted.has("nodes")) {
    const nodes = getNodesLayer(input);
    if (nodes) out.nodes = nodes;
  }
  if (wanted.has("topology") && "topology" in input) {
    out.topology = input.topology;
  }
  if (wanted.has("areas") && "areas" in input) {
    out.areas = input.areas;
  }
  if (wanted.has("topologyHeat") && "topologyHeat" in input) {
    out.topologyHeat = input.topologyHeat;
  }
  if ("schemaVersion" in input) {
    out.schemaVersion = input.schemaVersion;
  }
  return out;
}

/** Get the root octree node (level 0). Loaded once on client init. */
export async function getRoot(
  layers: OctreeLayer[] = ["nodes"],
): Promise<OctreeNodeResponse | null> {
  const root = await prisma.octreeNode.findFirst({
    where: { level: 0 },
    include: { children: { select: { id: true } } },
  });
  if (!root) return null;
  return toOctreeNodeResponse(root, layers);
}

/** Get a single octree node by ID. */
export async function getNode(
  id: string,
  layers: OctreeLayer[] = ["nodes"],
): Promise<OctreeNodeResponse | null> {
  const node = await prisma.octreeNode.findUnique({
    where: { id },
    include: { children: { select: { id: true } } },
  });
  if (!node) return null;
  return toOctreeNodeResponse(node, layers);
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

export function parseOctreeLayers(raw: string | null): OctreeLayer[] {
  if (!raw) return ["nodes"];
  const wanted = new Set<OctreeLayer>();
  const allowed = new Set<string>(OCTREE_LAYERS);
  for (const token of raw.split(",")) {
    const value = token.trim();
    if (allowed.has(value)) {
      wanted.add(value as OctreeLayer);
    }
  }
  return wanted.size > 0 ? [...wanted] : ["nodes"];
}
