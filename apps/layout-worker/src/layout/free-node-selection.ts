type FreeNodeCandidate = {
  id: string;
  layoutDirtyAt: Date | null;
};

type FreeNodeEdge = {
  parentId: string;
  childId: string;
  creditScore: number;
};

export type FreeNodeSelectionConfig = {
  strongNeighborRatio: number;
  strongNeighborMinCredit: number;
};

export function selectFreeNodeIds(
  nodes: FreeNodeCandidate[],
  edges: FreeNodeEdge[],
  config: FreeNodeSelectionConfig,
): Set<string> {
  const freeNodeIds = new Set(
    nodes
      .filter((node) => node.layoutDirtyAt !== null)
      .map((node) => node.id),
  );
  if (freeNodeIds.size === 0) return freeNodeIds;

  const positiveCredits = edges
    .map((edge) => edge.creditScore)
    .filter((credit) => credit > 0);
  if (positiveCredits.length === 0) return freeNodeIds;

  const maxPositiveCredit = Math.max(...positiveCredits);
  const threshold = Math.max(
    config.strongNeighborMinCredit,
    maxPositiveCredit * config.strongNeighborRatio,
  );

  let changed = true;
  while (changed) {
    changed = false;
    for (const edge of edges) {
      if (edge.creditScore < threshold) continue;
      if (!freeNodeIds.has(edge.parentId) && !freeNodeIds.has(edge.childId)) continue;

      if (!freeNodeIds.has(edge.parentId)) {
        freeNodeIds.add(edge.parentId);
        changed = true;
      }
      if (!freeNodeIds.has(edge.childId)) {
        freeNodeIds.add(edge.childId);
        changed = true;
      }
    }
  }

  return freeNodeIds;
}
