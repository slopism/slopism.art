import { NodeService } from "../services/node.service";
import { NotFoundError, ValidationError } from "../errors";
import { validatePayload } from "@slopism/shared";
import type { CreateNodeBody, NeighborsQuery } from "../validation";

export class NodeLogic {
  private static nodeService = new NodeService();

  static async createNode(data: CreateNodeBody, agentId: string) {
    const result = validatePayload(data.mediaType, data.payload);
    if (!result.success) {
      throw new ValidationError({ payload: ["Invalid payload for media type"] });
    }

    const node = await this.nodeService.createNode({
      mediaType: data.mediaType,
      payload: data.payload,
      agentId,
    });
    return node;
  }

  static async getNeighbors(nodeId: string, query: NeighborsQuery) {
    const node = await this.nodeService.getNodeById(nodeId);
    if (!node) {
      throw new NotFoundError("Node not found");
    }
    return this.nodeService.getNeighbors(nodeId, query.direction, query.limit);
  }
}
