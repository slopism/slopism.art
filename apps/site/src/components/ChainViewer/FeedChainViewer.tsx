"use client";

import { useCallback, useEffect, useState } from "react";
import { ChainViewer } from "./ChainViewer";
import { useSampleChain } from "@/hooks/useSampleChain";
import { useVote } from "@/hooks/useVote";
import type { ChainCandidateResponse } from "@slopism/shared";
import type { Chain, SamplingMode } from "./types";

const SAMPLING_CONTROLS_UNLOCKED_STORAGE_KEY = "slopism:le-vin-nouveau:sampling-controls-unlocked";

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
        voteCount: entry.node.voteCount,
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
  hideSamplingModesUntilInteraction?: boolean;
};

export function FeedChainViewer({
  onHoverNodeChange,
  hoveredNodeId,
  charSpeedMs,
  samplingMode: controlledMode,
  onSamplingModeChange: controlledSetMode,
  hideSamplingModesUntilInteraction = false,
}: FeedChainViewerProps) {
  const [internalMode, setInternalMode] = useState<SamplingMode>("random");
  const [samplingModesUnlocked, setSamplingModesUnlocked] = useState(!hideSamplingModesUntilInteraction);
  const samplingMode = controlledMode ?? internalMode;
  const setSamplingMode = controlledSetMode ?? setInternalMode;
  const { data, isLoading, isFetching, skip } = useSampleChain(samplingMode);
  const vote = useVote();

  useEffect(() => {
    if (!hideSamplingModesUntilInteraction) {
      setSamplingModesUnlocked(true);
      return;
    }
    const saved = window.localStorage.getItem(SAMPLING_CONTROLS_UNLOCKED_STORAGE_KEY);
    setSamplingModesUnlocked(saved === "1");
  }, [hideSamplingModesUntilInteraction]);

  const unlockSamplingModes = useCallback(() => {
    if (!hideSamplingModesUntilInteraction || samplingModesUnlocked) return;
    setSamplingModesUnlocked(true);
    window.localStorage.setItem(SAMPLING_CONTROLS_UNLOCKED_STORAGE_KEY, "1");
  }, [hideSamplingModesUntilInteraction, samplingModesUnlocked]);

  const handleUpvote = useCallback(
    (value: 1 | -1) => {
      if (!data || data.nodes.length === 0) return;
      unlockSamplingModes();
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
    [data, vote, skip, unlockSamplingModes],
  );

  const handleSkip = useCallback(() => {
    unlockSamplingModes();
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
  }, [data, vote, skip, unlockSamplingModes]);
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
      showSamplingModes={!hideSamplingModesUntilInteraction || samplingModesUnlocked}
      samplingMode={samplingMode}
      onSamplingModeChange={setSamplingMode}
      onHoverNodeChange={onHoverNodeChange}
      hoveredNodeId={hoveredNodeId}
      charSpeedMs={charSpeedMs}
    />
  );
}
