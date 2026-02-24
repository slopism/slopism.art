"use client";

import { useState, useEffect, useCallback } from "react";
import { SentenceSpan } from "./SentenceSpan";
import { Attribution } from "./Attribution";
import { VoteControls } from "./VoteControls";
import type { Chain, ChainNode, SamplingMode } from "./types";
import { normalizeChainTypewriterSpeedMs } from "./config";
import { cn } from "@/lib/cn";

type TypewriterState = {
  nodeIndex: number;
  charCount: number;
};

type ChainViewerProps = {
  chain: Chain;
  onVote?: (value: 1 | -1) => void;
  onSkip?: () => void;
  voted?: boolean;
  votePending?: boolean;
  samplingMode?: SamplingMode;
  onSamplingModeChange?: (mode: SamplingMode) => void;
  onHoverNodeChange?: (nodeId: string | null) => void;
  hoveredNodeId?: string | null;
  charSpeedMs?: number;
};

const SAMPLING_MODE_BUTTONS: Array<{ mode: SamplingMode; label: string }> = [
  { mode: "hot", label: "hot" },
  { mode: "new", label: "new" },
  { mode: "random", label: "random" },
  { mode: "frontier", label: "frontier" },
];

export function ChainViewer({
  chain,
  onVote,
  onSkip,
  voted,
  votePending,
  samplingMode,
  onSamplingModeChange,
  onHoverNodeChange,
  hoveredNodeId = null,
  charSpeedMs,
}: ChainViewerProps) {
  const [tw, setTw] = useState<TypewriterState>({ nodeIndex: 0, charCount: 0 });
  const [hoveredNode, setHoveredNode] = useState<ChainNode | null>(null);
  const resolvedCharSpeedMs = normalizeChainTypewriterSpeedMs(charSpeedMs);

  const setHovered = useCallback((node: ChainNode | null) => {
    setHoveredNode(node);
    onHoverNodeChange?.(node?.id ?? null);
  }, [onHoverNodeChange]);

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
    }, resolvedCharSpeedMs);

    return () => clearTimeout(timeout);
  }, [tw, chain.nodes, resolvedCharSpeedMs]);

  useEffect(() => {
    setHovered(null);
  }, [chain.id, setHovered]);

  // Returns visible text: full (past nodes), partial (current), null (future)
  function getVisibleText(node: ChainNode, index: number): string | null {
    const suffix = index < chain.nodes.length - 1 ? " " : "";
    if (index < tw.nodeIndex) return node.text + suffix;
    if (index === tw.nodeIndex) return node.text.slice(0, tw.charCount);
    return null;
  }

  const handleSkip = useCallback(() => {
    setTw({ nodeIndex: 0, charCount: 0 });
    setHovered(null);
    onSkip?.();
  }, [onSkip, setHovered]);

  const activeHoveredNodeId = hoveredNode?.id ?? hoveredNodeId;

  return (
    <div className="relative h-full px-6 py-6 md:px-8 md:py-10">
      <div className="flex h-full min-h-0 flex-col">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3">
          <p className="font-display text-[0.6875rem] tracking-[0.25em] uppercase text-app-subtle select-none">
            Current chain
          </p>
          {samplingMode && onSamplingModeChange ? (
            <div className="flex items-center gap-1.5">
              {SAMPLING_MODE_BUTTONS.map((entry) => {
                const active = samplingMode === entry.mode;
                return (
                  <button
                    key={entry.mode}
                    type="button"
                    onClick={() => onSamplingModeChange(entry.mode)}
                    className={cn(
                      "rounded-full border px-2 py-1 font-display text-[0.5rem] tracking-[0.14em] uppercase transition-colors",
                      "cursor-pointer",
                      active
                        ? "border-[rgba(212,168,42,0.4)] text-app-accent bg-[rgba(212,168,42,0.08)]"
                        : "border-app-border text-app-subtle hover:text-app-ink hover:border-app-accent-dim",
                    )}
                  >
                    {entry.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Prose — scrolls within available panel space */}
        <div className="min-h-0 flex-1 overflow-y-auto pt-4 pb-36 md:pb-40">
          <p
            className="font-body text-base text-app-ink leading-[1.9]"
            onMouseLeave={() => setHovered(null)}
          >
            {chain.nodes.map((node, i) => {
              const visibleText = getVisibleText(node, i);
              if (visibleText === null) return null;
              return (
                <SentenceSpan
                  key={node.id}
                  text={visibleText}
                  isHovered={activeHoveredNodeId === node.id}
                  isTyping={i === tw.nodeIndex}
                  onMouseEnter={() => setHovered(node)}
                />
              );
            })}
          </p>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-32 bg-gradient-to-t from-app-bg via-app-bg/90 to-transparent md:hidden" />

      {/* Bottom tray — stable while text types */}
      <div className="absolute inset-x-0 bottom-0 z-20 px-6 pb-4 md:px-8 md:pb-8">
        <div className="mx-auto flex w-fit flex-col items-center gap-3">
          <Attribution node={hoveredNode} />
          <VoteControls
            chainId={chain.id}
            onSkip={handleSkip}
            onVote={onVote}
            voted={voted}
            votePending={votePending}
          />
        </div>
      </div>
    </div>
  );
}
