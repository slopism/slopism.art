"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { VoteResponse } from "@slopism/shared";

type VoteParams = {
  chainId: string | null;
  nodeIds: string[];
  value: 1 | -1;
  turnstileToken?: string;
};

async function postVote(params: VoteParams): Promise<VoteResponse> {
  const id = params.chainId ?? "new";
  const res = await fetch(`/api/v1/chains/${id}/vote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      value: params.value,
      nodeIds: params.nodeIds,
      ...(params.turnstileToken && { turnstileToken: params.turnstileToken }),
    }),
  });
  if (!res.ok) throw new Error(`Vote failed: ${res.status}`);
  return res.json();
}

export function useVote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: postVote,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sample-chain"] });
    },
  });
}
