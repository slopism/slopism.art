"use client";

import { useCallback, useRef, useState } from "react";
import { ChainViewer } from "./ChainViewer";
import { useSampleChain } from "@/hooks/useSampleChain";
import { useVote } from "@/hooks/useVote";
import { useTurnstile } from "@/hooks/useTurnstile";
import type { ChainCandidateResponse } from "@slopism/shared";
import type { Chain, SamplingMode } from "./types";

function candidateToChain(candidate: ChainCandidateResponse): Chain {
  const fallbackId = candidate.nodes.map((entry) => entry.node.id).join("_");

  return {
    id: candidate.chainId ?? `candidate-${fallbackId || "empty"}`,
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
  const [samplingMode, setSamplingMode] = useState<SamplingMode>("random");
  const { data, isLoading, skip } = useSampleChain(samplingMode);
  const vote = useVote();
  const turnstileRef = useRef<HTMLDivElement>(null);
  const { token: turnstileToken, reset: resetTurnstile } =
    useTurnstile(turnstileRef);

  const handleUpvote = useCallback(
    (value: 1 | -1) => {
      if (!data || data.nodes.length === 0) return;
      vote.mutate(
        {
          chainId: data.chainId,
          nodeIds: data.nodes.map((n) => n.node.id),
          value,
          turnstileToken: turnstileToken ?? undefined,
        },
        {
          onSuccess: () => {
            resetTurnstile();
            skip();
          },
        },
      );
    },
    [data, vote, turnstileToken, resetTurnstile, skip],
  );

  const handleSkip = useCallback(() => {
    if (!data || data.nodes.length === 0) {
      skip();
      return;
    }

    vote.mutate(
      {
        chainId: data.chainId,
        nodeIds: data.nodes.map((n) => n.node.id),
        value: -1,
        turnstileToken: turnstileToken ?? undefined,
      },
      {
        onSuccess: () => resetTurnstile(),
        onSettled: () => skip(),
      },
    );
  }, [data, vote, turnstileToken, resetTurnstile, skip]);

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
        onVote={handleUpvote}
        onSkip={handleSkip}
        votePending={vote.isPending}
        samplingMode={samplingMode}
        onSamplingModeChange={setSamplingMode}
        onHoverNodeChange={onHoverNodeChange}
        hoveredNodeId={hoveredNodeId}
        charSpeedMs={charSpeedMs}
      />
      <div ref={turnstileRef} />
    </>
  );
}
