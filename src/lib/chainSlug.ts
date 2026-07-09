import type { ChainCandidateResponse } from "./chainTypes";

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

function hashString(value: string): string {
  let hash = FNV_OFFSET;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash.toString(36).padStart(7, "0");
}

export function getChainNodeIds(chain: Pick<ChainCandidateResponse, "nodes">): string[] {
  return chain.nodes.map((entry) => entry.node.id).filter(Boolean);
}

export function getChainSlugFromNodeIds(nodeIds: string[]): string {
  const key = nodeIds.join(",");
  const prefix = (nodeIds[0] ?? "chain").slice(0, 10).replace(/[^a-z0-9-]/gi, "").toLowerCase();
  return `${prefix || "chain"}-${nodeIds.length}-${hashString(key)}`;
}

export function getChainSlug(chain: Pick<ChainCandidateResponse, "nodes">): string {
  return getChainSlugFromNodeIds(getChainNodeIds(chain));
}
