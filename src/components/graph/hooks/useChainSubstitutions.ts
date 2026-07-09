"use client";

import { useQuery } from "@tanstack/react-query";
import type { ChainSubstitutionOverlay } from "../layers/ChainSubstitutionLayer";
import { getChainSubstitutions } from "@/lib/staticData";

async function fetchChainSubstitutions(
  nodeIds: string[],
  hops: number,
): Promise<ChainSubstitutionOverlay> {
  return getChainSubstitutions<ChainSubstitutionOverlay>(nodeIds, hops);
}

export function useChainSubstitutions(nodeIds: string[] | null, hops: number) {
  const clampedHops = Math.max(1, Math.min(3, Math.round(hops)));
  return useQuery({
    queryKey: ["chain-substitutions", clampedHops, ...(nodeIds ?? [])],
    queryFn: () => fetchChainSubstitutions(nodeIds ?? [], clampedHops),
    enabled: (nodeIds?.length ?? 0) >= 2,
    staleTime: 45_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });
}
