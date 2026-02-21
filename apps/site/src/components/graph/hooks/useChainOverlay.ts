"use client";

import { useQuery } from "@tanstack/react-query";

type ChainOverlayData = {
  positions: { x: number; y: number; z: number }[];
  nodeIds: string[];
};

async function fetchChainOverlay(): Promise<ChainOverlayData> {
  const res = await fetch("/api/v1/graph/chain-overlay");
  if (!res.ok) throw new Error(`Chain overlay fetch failed: ${res.status}`);
  return res.json();
}

export function useChainOverlay() {
  return useQuery({
    queryKey: ["chain-overlay"],
    queryFn: fetchChainOverlay,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });
}
