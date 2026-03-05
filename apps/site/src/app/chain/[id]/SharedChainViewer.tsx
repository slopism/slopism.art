"use client";

import { ChainViewer } from "@/components/ChainViewer/ChainViewer";
import type { Chain } from "@/components/ChainViewer/types";
import type { ChainResponse } from "@slopism/shared";

function chainResponseToChain(response: ChainResponse): Chain {
  return {
    id: response.id,
    nodes: response.nodes.map((entry) => {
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

type Props = {
  chain: ChainResponse;
};

export function SharedChainViewer({ chain }: Props) {
  const viewerChain = chainResponseToChain(chain);

  return (
    <ChainViewer
      chain={viewerChain}
      readOnly
      showSamplingModes={false}
      disableVote
      disableSkip
    />
  );
}
