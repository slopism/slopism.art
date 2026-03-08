"use client";

import { useCallback } from "react";
import { ChainViewer } from "./ChainViewer";
import { useSampleChain } from "@/hooks/useSampleChain";
import { useVote } from "@/hooks/useVote";
import type { ChainCandidateResponse } from "@slopism/shared";
import type { Chain } from "./types";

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
        prevEdge: entry.prevEdge,
        nextEdge: entry.nextEdge,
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
  // Keep the hook override parameter for future explorer/debug filters.
  // The canonical feed intentionally omits mode so the backend owns rotation.
  const { data, isLoading, isFetching, skip } = useSampleChain();
  const vote = useVote();

  const handleUpvote = useCallback(
    (value: 1 | -1) => {
      if (!data || data.nodes.length === 0) return;
      vote.mutate(
        {
          chainId: data.chainId,
          nodeIds: data.nodes.map((n) => n.node.id),
          value,
        },
        {
          onSuccess: () => skip(),
        },
      );
    },
    [data, vote, skip],
  );

  const handleSkip = useCallback(() => {
    if (!data || data.nodes.length === 0) {
      skip();
      return;
    }

    const chainId = data.chainId;
    const nodeIds = data.nodes.map((n) => n.node.id);

    vote.mutate(
      { chainId, nodeIds, value: -1 },
      {
        onSuccess: () => skip(),
      },
    );
  }, [data, vote, skip]);
  const hasData = !!data && data.nodes.length > 0;
  const chain = hasData
    ? candidateToChain(data)
    : { id: "pending-canonical", nodes: [] };

  return (
    <ChainViewer
      key={chain.id}
      chain={chain}
      onVote={handleUpvote}
      onSkip={handleSkip}
      votePending={vote.isPending}
      contentLoading={!hasData || isLoading || isFetching}
      disableVote={!hasData}
      onHoverNodeChange={onHoverNodeChange}
      hoveredNodeId={hoveredNodeId}
      charSpeedMs={charSpeedMs}
    />
  );
}
