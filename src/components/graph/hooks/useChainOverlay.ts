"use client";

import { useQuery } from "@tanstack/react-query";
import { getChainOverlay } from "@/lib/staticData";

type ChainOverlayData = {
  positions: { x: number; y: number; z: number }[];
  nodeIds: string[];
};

async function fetchChainOverlay(nodeIds: string[]): Promise<ChainOverlayData> {
  const overlay = await getChainOverlay(nodeIds);
  if (!overlay) throw new Error("Chain overlay unavailable for node set");
  return overlay;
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
