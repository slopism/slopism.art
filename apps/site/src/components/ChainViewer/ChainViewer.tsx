"use client";

import { useState, useEffect, useCallback } from "react";
import { Check, Copy } from "lucide-react";
import { SentenceSpan } from "./SentenceSpan";
import { Attribution } from "./Attribution";
import { VoteControls } from "./VoteControls";
import type { Chain, ChainNode, SamplingMode } from "./types";
import { normalizeChainTypewriterSpeedMs } from "./config";
import { cn } from "@/lib/cn";
import { Tooltip } from "@/components/primitives";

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
  contentLoading?: boolean;
  disableVote?: boolean;
  disableSkip?: boolean;
  showSamplingModes?: boolean;
  samplingMode?: SamplingMode;
  onSamplingModeChange?: (mode: SamplingMode) => void;
  onHoverNodeChange?: (nodeId: string | null) => void;
  hoveredNodeId?: string | null;
  charSpeedMs?: number;
};

const SAMPLING_MODE_BUTTONS: Array<{ mode: SamplingMode; label: string; tooltip: string }> = [
  { mode: "hot", label: "hot", tooltip: "Hot: starts in high-credit (popular) areas." },
  { mode: "new", label: "new", tooltip: "New: starts from recently created nodes." },
  { mode: "random", label: "random", tooltip: "Random: starts from any node uniformly." },
  { mode: "frontier", label: "frontier", tooltip: "Frontier: starts in low-credit (less explored) areas." },
];

export function ChainViewer({
  chain,
  onVote,
  onSkip,
  voted,
  votePending,
  contentLoading = false,
  disableVote = false,
  disableSkip = false,
  showSamplingModes = true,
  samplingMode,
  onSamplingModeChange,
  onHoverNodeChange,
  hoveredNodeId = null,
  charSpeedMs,
}: ChainViewerProps) {
  const [tw, setTw] = useState<TypewriterState>({ nodeIndex: 0, charCount: 0 });
  const [hoveredNode, setHoveredNode] = useState<ChainNode | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const resolvedCharSpeedMs = normalizeChainTypewriterSpeedMs(charSpeedMs);

  const setHovered = useCallback((node: ChainNode | null) => {
    setHoveredNode(node);
    onHoverNodeChange?.(node?.id ?? null);
  }, [onHoverNodeChange]);

  // Restart typewriter on chain change; reveal instantly for reduced motion users.
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTw(reduced ? { nodeIndex: chain.nodes.length, charCount: 0 } : { nodeIndex: 0, charCount: 0 });
  }, [chain.id, chain.nodes.length]);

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

  useEffect(() => {
    setCopyState("idle");
  }, [chain.id]);

  useEffect(() => {
    if (copyState === "idle") return;
    const timeout = setTimeout(() => setCopyState("idle"), 1400);
    return () => clearTimeout(timeout);
  }, [copyState]);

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

  const handleCopy = useCallback(async () => {
    if (contentLoading || chain.nodes.length === 0) return;
    const chainText = chain.nodes.map((node) => node.text.trim()).filter(Boolean).join(" ").trim();
    if (!chainText) return;

    try {
      await navigator.clipboard.writeText(chainText);
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
  }, [chain.nodes, contentLoading]);

  const activeHoveredNodeId = hoveredNode?.id ?? hoveredNodeId;

  return (
    <div className="relative h-full px-6 py-6 md:px-8 md:py-10">
      <div className="flex h-full min-h-0 flex-col">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3">
          <p className="font-display text-[0.6875rem] tracking-[0.25em] uppercase text-app-subtle select-none">
            Current chain text
          </p>
          <div className="flex items-center gap-2">
            <Tooltip
              content={
                copyState === "copied"
                  ? "Copied."
                  : copyState === "error"
                    ? "Copy failed."
                    : "Copy current chain text."
              }
              side="top"
            >
              <button
                type="button"
                onClick={handleCopy}
                disabled={contentLoading || chain.nodes.length === 0}
                aria-label="Copy current chain text"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-display text-[0.5625rem] tracking-[0.12em] uppercase transition-colors",
                  "cursor-pointer",
                  "border-app-border text-app-subtle hover:text-app-ink hover:border-app-accent-dim",
                  "disabled:opacity-50 disabled:cursor-not-allowed",
                )}
              >
                {copyState === "copied" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copyState === "copied" ? "copied" : "copy"}
              </button>
            </Tooltip>
            {showSamplingModes && samplingMode && onSamplingModeChange ? (
              <div className="flex items-center gap-1.5">
                {SAMPLING_MODE_BUTTONS.map((entry) => {
                  const active = samplingMode === entry.mode;
                  return (
                    <Tooltip key={entry.mode} content={entry.tooltip} side="top">
                      <button
                        type="button"
                        onClick={() => onSamplingModeChange(entry.mode)}
                        aria-label={`${entry.label} sampling mode. ${entry.tooltip}`}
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
                    </Tooltip>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>

        {/* Prose — scrolls within available panel space */}
        <div className="min-h-0 flex-1 overflow-y-auto pt-4 pb-36 md:pb-40">
          <p
            className="font-body text-base text-app-ink leading-[1.9] select-none"
            onMouseLeave={() => setHovered(null)}
          >
            {contentLoading ? (
              <span className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
                Loading chain…
              </span>
            ) : (
              chain.nodes.map((node, i) => {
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
              })
            )}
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
            disableVote={disableVote}
            disableSkip={disableSkip}
          />
        </div>
      </div>
    </div>
  );
}
