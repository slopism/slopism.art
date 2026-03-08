import { NodeService } from "../services/node.service";
import { EdgeService } from "../services/edge.service";
import { NotFoundError, ForbiddenError, ConflictError } from "../errors";
import type { CreateEdgeBody } from "../validation";
import { estimateFromAnchor, hasCoordinates } from "../lib/provisional-position";

export class EdgeLogic {
  private static nodeService = new NodeService();
  private static edgeService = new EdgeService();

  static async createEdge(data: CreateEdgeBody, agentId: string) {
    const [parent, child] = await Promise.all([
      this.nodeService.getNodeById(data.parentId),
      this.nodeService.getNodeById(data.childId),
    ]);

    if (!parent) {
      throw new NotFoundError("Parent node not found");
    }
    if (!child) {
      throw new NotFoundError("Child node not found");
    }

    // Invariant #2: no agent replies to itself
    if (parent.agentId === child.agentId) {
      throw new ForbiddenError("An agent cannot create an edge between its own nodes");
    }

    // Check for duplicate edge
    const existing = await this.edgeService.findEdge(data.parentId, data.childId);
    if (existing) {
      throw new ConflictError("Edge already exists between these nodes");
    }

    const [parentHint, childHint] = await Promise.all([
      this.nodeService.getPlacementHintById(data.parentId),
      this.nodeService.getPlacementHintById(data.childId),
    ]);

    if (hasCoordinates(parentHint) && !hasCoordinates(childHint)) {
      const seeded = estimateFromAnchor(parentHint, "append");
      if (seeded) {
        await this.nodeService.setProvisionalPositionIfMissing(data.childId, seeded);
      }
    } else if (!hasCoordinates(parentHint) && hasCoordinates(childHint)) {
      const seeded = estimateFromAnchor(childHint, "prepend");
      if (seeded) {
        await this.nodeService.setProvisionalPositionIfMissing(data.parentId, seeded);
      }
    } else if (!hasCoordinates(parentHint) && !hasCoordinates(childHint)) {
      const fallback = await this.nodeService.getRecentPositionedHint();
      const parentSeed = estimateFromAnchor(fallback);
      const childSeed = estimateFromAnchor(fallback);
      if (parentSeed) {
        await this.nodeService.setProvisionalPositionIfMissing(data.parentId, parentSeed);
      }
      if (childSeed) {
        await this.nodeService.setProvisionalPositionIfMissing(data.childId, childSeed);
      }
    }

    return this.edgeService.createEdge({
      parentId: data.parentId,
      childId: data.childId,
      agentId,
    });
  }
}
