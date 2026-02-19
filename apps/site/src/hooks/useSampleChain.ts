"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChainCandidateResponse } from "@slopism/shared";

async function fetchSample(mode: string): Promise<ChainCandidateResponse> {
  const res = await fetch(`/api/v1/graph/sample?mode=${mode}`);
  if (!res.ok) throw new Error(`Sample failed: ${res.status}`);
  return res.json();
}

export function useSampleChain(mode: string = "random") {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["sample-chain", mode],
    queryFn: () => fetchSample(mode),
  });

  const skip = () => {
    queryClient.invalidateQueries({ queryKey: ["sample-chain", mode] });
  };

  return { ...query, skip };
}
