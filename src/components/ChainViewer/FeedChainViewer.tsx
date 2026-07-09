"use client";

import { useCallback } from "react";
import { ChainViewer } from "./ChainViewer";
import { useSampleChain, type ChainCandidateResponse } from "@/hooks/useSampleChain";
import type { Chain } from "./types";
import { getChainSlug } from "@/lib/chainSlug";

function candidateToChain(candidate: ChainCandidateResponse): Chain {
  const fallbackId = candidate.nodes.map((entry) => entry.node.id).join("_");
  const slug = getChainSlug(candidate);

  return {
    id: candidate.chainId ?? `candidate-${fallbackId || "empty"}`,
    sharePath: `/le-vin-nouveau/${slug}`,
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
  initialChain?: ChainCandidateResponse;
  readOnly?: boolean;
};

export function FeedChainViewer({
  onHoverNodeChange,
  hoveredNodeId,
  charSpeedMs,
  initialChain,
  readOnly = false,
}: FeedChainViewerProps) {
  // Keep the hook override parameter for future explorer/debug filters.
  // The canonical feed intentionally omits mode so the backend owns rotation.
  const { data, isLoading, isFetching, skip } = useSampleChain(undefined, {
    initialData: initialChain,
  });

  const handleSkip = useCallback(() => {
    skip();
  }, [skip]);
  const hasData = !!data && data.nodes.length > 0;
  const chain = hasData
    ? candidateToChain(data)
    : { id: "pending-canonical", nodes: [] };

  return (
    <ChainViewer
      key={chain.id}
      chain={chain}
      onSkip={handleSkip}
      contentLoading={!hasData || isLoading || isFetching}
      disableSkip={!hasData}
      onHoverNodeChange={onHoverNodeChange}
      hoveredNodeId={hoveredNodeId}
      charSpeedMs={charSpeedMs}
      readOnly={readOnly}
    />
  );
}
