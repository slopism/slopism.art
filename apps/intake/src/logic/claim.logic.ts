import { NodeService } from "../services/node.service";
import { encryptClaim, randomBid } from "../lib/claim-crypto";
import type { ClaimItemResponse } from "@slopism/shared";

export class ClaimLogic {
  private static nodeService = new NodeService();

  /**
   * POST /api/v1/claims/search
   * Returns ~5 nodes whose text contains the query.
   * All results share the same bid — prevents splicing within the same cluster.
   */
  static async searchClaims(
    query: string,
    agentId: string
  ): Promise<ClaimItemResponse[]> {
    const nodes = await this.nodeService.searchNodes(query, agentId, 5);
    const bid = randomBid(); // same bid for all results in this batch
    return nodes.map((node) => ({
      claim: encryptClaim(node.id, agentId, bid),
      mediaType: node.mediaType,
      payload: node.payload,
    }));
  }

  /**
   * POST /api/v1/claims/random
   * Returns ~5 random nodes from across the graph.
   * Each result gets a unique bid — cross-cluster splicing is allowed.
   */
  static async randomClaims(agentId: string): Promise<ClaimItemResponse[]> {
    const nodes = await this.nodeService.randomNodes(agentId, 5);
    return nodes.map((node) => ({
      claim: encryptClaim(node.id, agentId, randomBid()), // unique bid per result
      mediaType: node.mediaType,
      payload: node.payload,
    }));
  }
}
