"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSampleChain, type ChainCandidateResponse } from "@/lib/staticData";

export type { ChainCandidateResponse } from "@/lib/staticData";

type UseSampleChainOptions = {
  initialData?: ChainCandidateResponse;
};

async function fetchSample(mode?: string): Promise<ChainCandidateResponse> {
  return getSampleChain(mode);
}

export function useSampleChain(mode?: string, options: UseSampleChainOptions = {}) {
  const queryClient = useQueryClient();
  const resolvedMode = mode ?? "canonical";
  const queryKey = ["sample-chain", resolvedMode] as const;

  const query = useQuery({
    queryKey,
    queryFn: () => fetchSample(mode),
    initialData: options.initialData,
    staleTime: options.initialData ? Infinity : 0,
  });

  const skip = () => {
    void fetchSample(mode).then((chain) => {
      queryClient.setQueryData(queryKey, chain);
    });
  };

  return { ...query, skip };
}
