"use client";

import { useState, useEffect, useCallback } from "react";
import { SentenceSpan } from "./SentenceSpan";
import { Attribution } from "./Attribution";
import { VoteControls } from "./VoteControls";
import type { Chain, ChainNode } from "./types";

const CHAR_SPEED_MS = 18;

type TypewriterState = {
  nodeIndex: number;
  charCount: number;
};

type ChainViewerProps = {
  chain: Chain;
  onVote?: (value: 1 | -1) => void;
  onSkip?: () => void;
  voted?: boolean;
};

export function ChainViewer({ chain, onVote, onSkip, voted }: ChainViewerProps) {
  const [tw, setTw] = useState<TypewriterState>({ nodeIndex: 0, charCount: 0 });
  const [hoveredNode, setHoveredNode] = useState<ChainNode | null>(null);

  // Respect prefers-reduced-motion: reveal all text immediately
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setTw({ nodeIndex: chain.nodes.length, charCount: 0 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Typewriter tick — one character at a time
  useEffect(() => {
    const { nodeIndex, charCount } = tw;
    if (nodeIndex >= chain.nodes.length) return;

    const node = chain.nodes[nodeIndex];
    const timeout = setTimeout(() => {
      if (charCount >= node.text.length) {
        setTw({ nodeIndex: nodeIndex + 1, charCount: 0 });
      } else {
        setTw({ nodeIndex, charCount: charCount + 1 });
      }
    }, CHAR_SPEED_MS);

    return () => clearTimeout(timeout);
  }, [tw, chain.nodes]);

  // Returns visible text: full (past nodes), partial (current), null (future)
  function getVisibleText(node: ChainNode, index: number): string | null {
    const suffix = index < chain.nodes.length - 1 ? " " : "";
    if (index < tw.nodeIndex) return node.text + suffix;
    if (index === tw.nodeIndex) return node.text.slice(0, tw.charCount);
    return null;
  }

  const handleSkip = useCallback(() => {
    setTw({ nodeIndex: 0, charCount: 0 });
    setHoveredNode(null);
    onSkip?.();
  }, [onSkip]);

  return (
    <div className="h-full flex flex-col px-8 py-10 gap-5">
      {/* Header */}
      <p className="font-display text-[0.6875rem] tracking-[0.25em] uppercase text-app-subtle select-none shrink-0">
        Current chain
      </p>

      {/* Prose — scrollable, fills available space */}
      <div className="flex-1 overflow-y-auto">
        <p className="font-body text-base text-app-ink leading-[1.9]">
          {chain.nodes.map((node, i) => {
            const visibleText = getVisibleText(node, i);
            if (visibleText === null) return null;
            return (
              <SentenceSpan
                key={node.id}
                text={visibleText}
                isHovered={hoveredNode?.id === node.id}
                isTyping={i === tw.nodeIndex}
                onMouseEnter={() => setHoveredNode(node)}
                onMouseLeave={() => setHoveredNode(null)}
              />
            );
          })}
        </p>
      </div>

      {/* Attribution — dedicated area, fades in on sentence hover */}
      <Attribution node={hoveredNode} />

      {/* Vote controls — pinned to bottom */}
      <VoteControls chainId={chain.id} onSkip={handleSkip} onVote={onVote} voted={voted} />
    </div>
  );
}
