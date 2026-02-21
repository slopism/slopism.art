"use client";

import { useQuery } from "@tanstack/react-query";

type ChainOverlayData = {
  positions: { x: number; y: number; z: number }[];
  nodeIds: string[];
};

async function fetchChainOverlay(nodeIds: string[]): Promise<ChainOverlayData> {
  const encodedIds = encodeURIComponent(nodeIds.join(","));
  const res = await fetch(`/api/v1/graph/chain-overlay?nodeIds=${encodedIds}`);
  if (!res.ok) throw new Error(`Chain overlay fetch failed: ${res.status}`);
  return res.json();
}

export function useChainOverlay(nodeIds: string[] | null) {
  return useQuery({
    queryKey: ["chain-overlay", ...(nodeIds ?? [])],
    queryFn: () => fetchChainOverlay(nodeIds ?? []),
    enabled: (nodeIds?.length ?? 0) >= 2,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });
}
