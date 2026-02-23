"use client";

import { useQuery } from "@tanstack/react-query";
import type { ChainSubstitutionOverlay } from "../layers/ChainSubstitutionLayer";

async function fetchChainSubstitutions(
  nodeIds: string[],
  hops: number,
): Promise<ChainSubstitutionOverlay> {
  const encodedIds = encodeURIComponent(nodeIds.join(","));
  const res = await fetch(
    `/api/v1/graph/chain-substitutions?nodeIds=${encodedIds}&hops=${hops}`,
  );
  if (!res.ok) {
    throw new Error(`Chain substitutions fetch failed: ${res.status}`);
  }
  return res.json();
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
