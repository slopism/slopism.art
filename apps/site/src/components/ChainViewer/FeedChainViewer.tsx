"use client";

import { useCallback, useState } from "react";
import { ChainViewer } from "./ChainViewer";
import { useSampleChain } from "@/hooks/useSampleChain";
import { useVote } from "@/hooks/useVote";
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
  samplingMode?: SamplingMode;
  onSamplingModeChange?: (mode: SamplingMode) => void;
};

export function FeedChainViewer({
  onHoverNodeChange,
  hoveredNodeId,
  charSpeedMs,
  samplingMode: controlledMode,
  onSamplingModeChange: controlledSetMode,
}: FeedChainViewerProps) {
  const [internalMode, setInternalMode] = useState<SamplingMode>("random");
  const samplingMode = controlledMode ?? internalMode;
  const setSamplingMode = controlledSetMode ?? setInternalMode;
  const { data, isLoading, isFetching, skip } = useSampleChain(samplingMode);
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

    // Capture before clearing
    const chainId = data.chainId;
    const nodeIds = data.nodes.map((n) => n.node.id);

    // Immediately transition to loading
    skip();

    // Fire downvote in background (fire-and-forget)
    vote.mutate({ chainId, nodeIds, value: -1 });
  }, [data, vote, skip]);
  const hasData = !!data && data.nodes.length > 0;
  const chain = hasData
    ? candidateToChain(data)
    : { id: `pending-${samplingMode}`, nodes: [] };

  return (
    <ChainViewer
      key={chain.id}
      chain={chain}
      onVote={handleUpvote}
      onSkip={handleSkip}
      votePending={vote.isPending}
      contentLoading={!hasData || isLoading || isFetching}
      disableVote={!hasData}
      samplingMode={samplingMode}
      onSamplingModeChange={setSamplingMode}
      onHoverNodeChange={onHoverNodeChange}
      hoveredNodeId={hoveredNodeId}
      charSpeedMs={charSpeedMs}
    />
  );
}
