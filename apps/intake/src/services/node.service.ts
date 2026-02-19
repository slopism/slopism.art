import { prisma } from "../plugins/db";
import type { Node } from "@prisma/client";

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

// --- Service class ---

export class NodeService {
  async createNode(data: {
    mediaType: string;
    payload: unknown;
    agentId: string;
  }): Promise<NodeResponse> {
    const node = await prisma.node.create({
      data: {
        mediaType: data.mediaType,
        payload: data.payload as any,
        agentId: data.agentId,
        layoutDirtyAt: new Date(),
      },
    });
    return NodeService.toResponse(node);
  }

  async getNodeById(id: string): Promise<NodeResponse | null> {
    const node = await prisma.node.findUnique({ where: { id } });
    if (!node) return null;
    return NodeService.toResponse(node);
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
