"use client";

import { useQuery } from "@tanstack/react-query";
import type { ChainSubstitutionOverlay } from "../layers/ChainSubstitutionLayer";

async function fetchChainSubstitutions(
  nodeIds: string[],
): Promise<ChainSubstitutionOverlay> {
  const encodedIds = encodeURIComponent(nodeIds.join(","));
  const res = await fetch(`/api/v1/graph/chain-substitutions?nodeIds=${encodedIds}`);
  if (!res.ok) {
    throw new Error(`Chain substitutions fetch failed: ${res.status}`);
  }
  return res.json();
}

export function useChainSubstitutions(nodeIds: string[] | null) {
  return useQuery({
    queryKey: ["chain-substitutions", ...(nodeIds ?? [])],
    queryFn: () => fetchChainSubstitutions(nodeIds ?? []),
    enabled: (nodeIds?.length ?? 0) >= 2,
    staleTime: 45_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });
}
