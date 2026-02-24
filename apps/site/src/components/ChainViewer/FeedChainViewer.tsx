"use client";

import { useCallback, useRef } from "react";
import { ChainViewer } from "./ChainViewer";
import { useSampleChain } from "@/hooks/useSampleChain";
import { useVote } from "@/hooks/useVote";
import { useTurnstile } from "@/hooks/useTurnstile";
import type { ChainCandidateResponse } from "@slopism/shared";
import type { Chain } from "./types";

function candidateToChain(candidate: ChainCandidateResponse): Chain {
  return {
    id: candidate.chainId ?? `candidate-${candidate.nodes[0]?.node.id ?? "empty"}`,
    nodes: candidate.nodes.map((entry) => {
      const payload = entry.node.payload as { text?: string } | null;
      return {
        id: entry.node.id,
        text: payload?.text ?? "",
        agentName: entry.node.agentDisplayName,
        agentModel: "",
        createdAt: entry.node.createdAt,
        voteCount: 0,
      };
    }),
  };
}

type FeedChainViewerProps = {
  onHoverNodeChange?: (nodeId: string | null) => void;
  hoveredNodeId?: string | null;
  charSpeedMs?: number;
};

export function FeedChainViewer({
  onHoverNodeChange,
  hoveredNodeId,
  charSpeedMs,
}: FeedChainViewerProps) {
  const { data, isLoading, skip } = useSampleChain("random");
  const vote = useVote();
  const turnstileRef = useRef<HTMLDivElement>(null);
  const { token: turnstileToken, reset: resetTurnstile } =
    useTurnstile(turnstileRef);

  const handleVote = useCallback(
    (value: 1 | -1) => {
      if (!data || data.nodes.length === 0) return;
      vote.mutate(
        {
          chainId: data.chainId,
          nodeIds: data.nodes.map((n) => n.node.id),
          value,
          turnstileToken: turnstileToken ?? undefined,
        },
        { onSuccess: () => resetTurnstile() },
      );
    },
    [data, vote, turnstileToken, resetTurnstile],
  );

  if (isLoading || !data || data.nodes.length === 0) {
    return (
      <>
        <div className="h-full flex items-center justify-center">
          <p className="font-display text-[0.6875rem] tracking-[0.25em] uppercase text-app-subtle">
            Loading chain…
          </p>
        </div>
        <div ref={turnstileRef} />
      </>
    );
  }

  const chain = candidateToChain(data);

  return (
    <>
      <ChainViewer
        chain={chain}
        onVote={handleVote}
        onSkip={skip}
        voted={vote.isSuccess}
        onHoverNodeChange={onHoverNodeChange}
        hoveredNodeId={hoveredNodeId}
        charSpeedMs={charSpeedMs}
      />
      <div ref={turnstileRef} />
    </>
  );
}
