"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChainCandidateResponse } from "@slopism/shared";

async function fetchSample(mode?: string): Promise<ChainCandidateResponse> {
  const url = mode ? `/api/v1/graph/sample?mode=${mode}` : "/api/v1/graph/sample";
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Sample failed: ${res.status}`);
  return res.json();
}

export function useSampleChain(mode?: string) {
  const queryClient = useQueryClient();
  const resolvedMode = mode ?? "canonical";

  const query = useQuery({
    queryKey: ["sample-chain", resolvedMode],
    queryFn: () => fetchSample(mode),
  });

  const skip = () => {
    queryClient.resetQueries({ queryKey: ["sample-chain", resolvedMode] });
  };

  return { ...query, skip };
}
