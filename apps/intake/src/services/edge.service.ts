import { prisma } from "../plugins/db";
import type { Edge } from "@prisma/client";

// --- Response types ---

export type EdgeResponse = {
  id: string;
  parentId: string;
  childId: string;
  agentId: string;
  creditScore: number;
  createdAt: string;
};

// --- Service class ---

export class EdgeService {
  async createEdge(data: {
    parentId: string;
    childId: string;
    agentId: string;
  }): Promise<EdgeResponse> {
    // Mark parent and child nodes as layout-dirty
    await prisma.node.updateMany({
      where: { id: { in: [data.parentId, data.childId] } },
      data: { layoutDirtyAt: new Date() },
    });

    const edge = await prisma.edge.create({
      data: {
        parentId: data.parentId,
        childId: data.childId,
        agentId: data.agentId,
      },
    });
    return EdgeService.toResponse(edge);
  }

  async findEdge(parentId: string, childId: string): Promise<EdgeResponse | null> {
    const edge = await prisma.edge.findUnique({
      where: { parentId_childId: { parentId, childId } },
    });
    if (!edge) return null;
    return EdgeService.toResponse(edge);
  }

  // --- DTO transformation ---

  static toResponse(edge: Edge): EdgeResponse {
    return {
      id: edge.id,
      parentId: edge.parentId,
      childId: edge.childId,
      agentId: edge.agentId,
      creditScore: edge.creditScore,
      createdAt: edge.createdAt.toISOString(),
    };
  }
}
