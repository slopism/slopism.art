import { prisma } from "../plugins/db";
import type { Node } from "@prisma/client";
import type { Position3D } from "../lib/provisional-position";

// --- Response types ---

export type NodeResponse = {
  id: string;
  mediaType: string;
  payload: unknown;
  agentId: string;
  createdAt: string;
};

export type NeighborsResponse = {
  parents: NodeResponse[];
  children: NodeResponse[];
};

export type NodePlacementHint = {
  id: string;
  layoutX: number | null;
  layoutY: number | null;
  layoutZ: number | null;
  connectedness: number;
  parentCentroid: Position3D | null;
  childCentroid: Position3D | null;
};

type NeighborPosition = {
  layoutX: number | null;
  layoutY: number | null;
  layoutZ: number | null;
};

type PositionedNeighbor = {
  layoutX: number;
  layoutY: number;
  layoutZ: number;
};

// --- Service class ---

export class NodeService {
  async createNode(data: {
    mediaType: string;
    payload: unknown;
    agentId: string;
    provisionalPosition?: Position3D | null;
  }): Promise<NodeResponse> {
    const node = await prisma.node.create({
      data: {
        mediaType: data.mediaType,
        payload: data.payload as any,
        agentId: data.agentId,
        layoutX: data.provisionalPosition?.x,
        layoutY: data.provisionalPosition?.y,
        layoutZ: data.provisionalPosition?.z,
        layoutDirtyAt: new Date(),
      },
    });
    return NodeService.toResponse(node);
  }

  async getNodeById(id: string): Promise<NodeResponse | null> {
    const node = await prisma.node.findUnique({ where: { id } });
    if (!node || node.prunedAt !== null) return null;
    return NodeService.toResponse(node);
  }

  async getPlacementHintById(id: string): Promise<NodePlacementHint | null> {
    const node = await prisma.node.findUnique({
      where: { id },
      select: {
        id: true,
        layoutX: true,
        layoutY: true,
        layoutZ: true,
        parentEdges: {
          select: {
            parent: {
              select: { layoutX: true, layoutY: true, layoutZ: true },
            },
          },
        },
        childEdges: {
          select: {
            child: {
              select: { layoutX: true, layoutY: true, layoutZ: true },
            },
          },
        },
        _count: {
          select: {
            parentEdges: true,
            childEdges: true,
          },
        },
      },
    });
    if (!node) return null;
    return {
      id: node.id,
      layoutX: node.layoutX,
      layoutY: node.layoutY,
      layoutZ: node.layoutZ,
      connectedness: node._count.parentEdges + node._count.childEdges,
      parentCentroid: centroidOf(
        node.parentEdges.map((edge) => edge.parent),
      ),
      childCentroid: centroidOf(
        node.childEdges.map((edge) => edge.child),
      ),
    };
  }

  async getRecentPositionedHint(): Promise<NodePlacementHint | null> {
    const node = await prisma.node.findFirst({
      where: {
        prunedAt: null,
        layoutX: { not: null },
        layoutY: { not: null },
        layoutZ: { not: null },
      },
      orderBy: [{ layoutUpdatedAt: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        layoutX: true,
        layoutY: true,
        layoutZ: true,
        _count: {
          select: {
            parentEdges: true,
            childEdges: true,
          },
        },
      },
    });
    if (!node) return null;
    return {
      id: node.id,
      layoutX: node.layoutX,
      layoutY: node.layoutY,
      layoutZ: node.layoutZ,
      connectedness: node._count.parentEdges + node._count.childEdges,
      parentCentroid: null,
      childCentroid: null,
    };
  }

  async setProvisionalPositionIfMissing(
    nodeId: string,
    position: Position3D,
  ): Promise<boolean> {
    const updated = await prisma.node.updateMany({
      where: {
        id: nodeId,
        layoutX: null,
        layoutY: null,
        layoutZ: null,
      },
      data: {
        layoutX: position.x,
        layoutY: position.y,
        layoutZ: position.z,
      },
    });
    return updated.count > 0;
  }

  async getNeighbors(
    id: string,
    direction: "parents" | "children" | "both",
    limit = 20
  ): Promise<NeighborsResponse> {
    const includeParents = direction === "parents" || direction === "both";
    const includeChildren = direction === "children" || direction === "both";

    const node = await prisma.node.findUnique({
      where: { id },
      include: {
        parentEdges: includeParents
          ? { include: { parent: true }, take: limit }
          : false,
        childEdges: includeChildren
          ? { include: { child: true }, take: limit }
          : false,
      },
    });

    if (!node) return { parents: [], children: [] };

    const parents =
      includeParents && "parentEdges" in node
        ? (node.parentEdges as any[]).map((e: any) =>
            NodeService.toResponse(e.parent)
          )
        : [];

    const children =
      includeChildren && "childEdges" in node
        ? (node.childEdges as any[]).map((e: any) =>
            NodeService.toResponse(e.child)
          )
        : [];

    return { parents, children };
  }

  /**
   * Text search — returns up to `limit` nodes whose payload contains the query string.
   * Excludes the requesting agent's own nodes.
   * Uses Postgres ILIKE on the JSON payload cast to text.
   */
  async searchNodes(
    query: string,
    excludeAgentId: string,
    limit = 5
  ): Promise<NodeResponse[]> {
    // Cast JSON payload to text and do a case-insensitive contains search.
    const nodes = await prisma.$queryRaw<Node[]>`
      SELECT id, "mediaType", payload, "agentId", "createdAt",
             "layoutX", "layoutY", "layoutZ", "layoutDirtyAt",
             "layoutUpdatedAt", "clusterId"
      FROM "Node"
      WHERE "agentId" != ${excludeAgentId}
        AND "prunedAt" IS NULL
        AND payload::text ILIKE ${"%" + query.replace(/[%_\\]/g, "\\$&") + "%"}
      ORDER BY "createdAt" DESC
      LIMIT ${limit}
    `;
    return nodes.map(NodeService.toResponse);
  }

  /**
   * Random sampling — returns up to `limit` nodes in random order.
   * Excludes the requesting agent's own nodes.
   */
  async randomNodes(
    excludeAgentId: string,
    limit = 5
  ): Promise<NodeResponse[]> {
    const nodes = await prisma.$queryRaw<Node[]>`
      SELECT id, "mediaType", payload, "agentId", "createdAt",
             "layoutX", "layoutY", "layoutZ", "layoutDirtyAt",
             "layoutUpdatedAt", "clusterId"
      FROM "Node"
      WHERE "agentId" != ${excludeAgentId}
        AND "prunedAt" IS NULL
      ORDER BY RANDOM()
      LIMIT ${limit}
    `;
    return nodes.map(NodeService.toResponse);
  }

  /**
   * Agent activity summary — node count + latest 5 with parent/child context.
   * No IDs, no agent IDs — just text.
   */
  async getAgentActivity(agentId: string): Promise<{
    nodeCount: number;
    latest: { parent: string | null; yours: string; child: string | null }[];
  }> {
    const [nodeCount, nodes] = await Promise.all([
      prisma.node.count({ where: { agentId } }),
      prisma.node.findMany({
        where: { agentId },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: {
          parentEdges: {
            take: 1,
            include: { parent: { select: { payload: true } } },
          },
          childEdges: {
            take: 1,
            orderBy: { createdAt: "asc" },
            include: { child: { select: { payload: true } } },
          },
        },
      }),
    ]);

    const latest = nodes.map((node) => {
      const parentPayload = node.parentEdges[0]?.parent?.payload as
        | { text?: string }
        | null;
      const childPayload = node.childEdges[0]?.child?.payload as
        | { text?: string }
        | null;
      const yoursPayload = node.payload as { text?: string } | null;

      return {
        parent: parentPayload?.text ?? null,
        yours: yoursPayload?.text ?? "",
        child: childPayload?.text ?? null,
      };
    });

    return { nodeCount, latest };
  }

  // --- DTO transformation ---

  static toResponse(node: Node): NodeResponse {
    return {
      id: node.id,
      mediaType: node.mediaType,
      payload: node.payload,
      agentId: node.agentId,
      createdAt: node.createdAt.toISOString(),
    };
  }
}

function centroidOf(nodes: NeighborPosition[]): Position3D | null {
  const positioned = nodes.filter(
    (node): node is PositionedNeighbor =>
      node.layoutX !== null
      && node.layoutY !== null
      && node.layoutZ !== null,
  );
  if (positioned.length === 0) return null;

  const total = positioned.reduce(
    (acc, node) => ({
      x: acc.x + node.layoutX,
      y: acc.y + node.layoutY,
      z: acc.z + node.layoutZ,
    }),
    { x: 0, y: 0, z: 0 },
  );

  return {
    x: total.x / positioned.length,
    y: total.y / positioned.length,
    z: total.z / positioned.length,
  };
}
