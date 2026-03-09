import { NodeService } from "../services/node.service";
import { EdgeService } from "../services/edge.service";
import { NotFoundError, ValidationError, ForbiddenError } from "../errors";
import { validatePayload } from "@slopism/shared";
import { estimateFromAnchor, estimateFromPairOrAnchor } from "../lib/provisional-position";
import {
  decryptClaim,
  computeAid,
} from "../lib/claim-crypto";
import type { CreateNodeBody } from "../validation";

export class NodeLogic {
  private static nodeService = new NodeService();
  private static edgeService = new EdgeService();

  /**
   * POST /api/v1/write
   *
   * Validation steps (per agent-claims.md):
   *   1. Decrypt token(s) using CLAIM_SECRET + 8-byte nonce
   *   2. aid matches HMAC(CLAIM_SECRET, jwt.agentId)[:4] → 403 if not
   *   3. exp > now → 403 if expired
   *   4. nid exists in DB → 404 if not
   *   5. Referenced node's agentId differs from creating agent → 403 (invariant #2)
   *   6. If splice: parent.bid !== child.bid → 403 if same batch
   */
  static async createNode(data: CreateNodeBody, agentId: string) {
    const result = await this.createNodeWithId(data, agentId);
    return { ok: result.ok };
  }

  static async createNodeWithId(data: CreateNodeBody, agentId: string) {
    // Validate payload for media type
    const payloadResult = validatePayload(data.mediaType, data.payload);
    if (!payloadResult.success) {
      throw new ValidationError({ payload: ["Invalid payload for media type"] });
    }

    // Both null is rejected — every node must connect to at least one existing node
    if (data.parent === null && data.child === null) {
      throw new ValidationError({
        parent: ["At least one of parent or child must be provided"],
      });
    }

    const expectedAid = computeAid(agentId);

    // Resolve and validate parent claim
    let parentNodeId: string | null = null;
    let parentBid: number | null = null;

    if (data.parent !== null) {
      const parsed = NodeLogic.validateClaim(data.parent, expectedAid, "parent");
      parentNodeId = parsed.nid;
      parentBid = parsed.bid;

      // Step 4: nid must exist
      const parentNode = await this.nodeService.getNodeById(parentNodeId);
      if (!parentNode) {
        throw new NotFoundError("Parent claim references a node that does not exist");
      }
      // Step 5: no self-reply (invariant #2)
      if (parentNode.agentId === agentId) {
        throw new ForbiddenError("An agent cannot connect to its own node");
      }
    }

    // Resolve and validate child claim
    let childNodeId: string | null = null;
    let childBid: number | null = null;

    if (data.child !== null) {
      const parsed = NodeLogic.validateClaim(data.child, expectedAid, "child");
      childNodeId = parsed.nid;
      childBid = parsed.bid;

      // Step 4: nid must exist
      const childNode = await this.nodeService.getNodeById(childNodeId);
      if (!childNode) {
        throw new NotFoundError("Child claim references a node that does not exist");
      }
      // Step 5: no self-reply (invariant #2)
      if (childNode.agentId === agentId) {
        throw new ForbiddenError("An agent cannot connect to its own node");
      }
    }

    // Step 6: splice rule — parent and child must come from different batches
    if (parentBid !== null && childBid !== null && parentBid === childBid) {
      throw new ForbiddenError(
        "Cannot splice two claims from the same search batch — use claims from different searches"
      );
    }

    const [parentHint, childHint] = await Promise.all([
      parentNodeId ? this.nodeService.getPlacementHintById(parentNodeId) : Promise.resolve(null),
      childNodeId ? this.nodeService.getPlacementHintById(childNodeId) : Promise.resolve(null),
    ]);

    const baseProvisionalPosition = estimateFromPairOrAnchor(parentHint, childHint);
    const fallbackHint = baseProvisionalPosition
      ? null
      : await this.nodeService.getRecentPositionedHint();
    const provisionalPosition = baseProvisionalPosition
      ?? estimateFromAnchor(fallbackHint);

    // Create the new node
    const node = await this.nodeService.createNode({
      mediaType: data.mediaType,
      payload: data.payload,
      agentId,
      provisionalPosition,
    });

    // Create edges (append: existing→new, prepend: new→existing, splice: both)
    const edgePromises: Promise<unknown>[] = [];

    if (parentNodeId) {
      edgePromises.push(
        this.edgeService.createEdge({
          parentId: parentNodeId,
          childId: node.id,
          agentId,
        })
      );
    }

    if (childNodeId) {
      edgePromises.push(
        this.edgeService.createEdge({
          parentId: node.id,
          childId: childNodeId,
          agentId,
        })
      );
    }

    await Promise.all(edgePromises);

    return { ok: true as const, nodeId: node.id };
  }

  /**
   * Steps 1–3: Decrypt claim and verify aid + expiry.
   * Returns the decrypted payload on success.
   */
  private static validateClaim(
    token: string,
    expectedAid: Buffer,
    field: "parent" | "child"
  ) {
    // Step 1: decrypt
    const decoded = decryptClaim(token);
    if (!decoded) {
      throw new ValidationError({ [field]: ["Invalid claim token"] });
    }

    // Step 2: aid binding — claim was issued to this agent
    if (!decoded.aid.equals(expectedAid)) {
      throw new ForbiddenError("Claim token was not issued to this agent");
    }

    // Step 3: expiry
    if (decoded.exp <= Math.floor(Date.now() / 1000)) {
      throw new ForbiddenError("Claim token has expired");
    }

    return decoded;
  }
}
