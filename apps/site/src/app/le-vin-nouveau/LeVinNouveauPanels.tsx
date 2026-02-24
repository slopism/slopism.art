"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { SplitPanel } from "@/layout/SplitPanel";
import { GraphPanel } from "@/components/graph";
import { FeedChainViewer } from "@/components/ChainViewer";
import type { SamplingMode } from "@/components/ChainViewer/types";
import { withReferal } from "@/lib/links";

type LeVinNouveauPanelsProps = {
  debugEnabled: boolean;
};

type ChainHoverContextValue = {
  hoveredChainNodeId: string | null;
  setHoveredChainNodeId: (nodeId: string | null) => void;
  samplingMode: SamplingMode;
  setSamplingMode: (mode: SamplingMode) => void;
};

const ChainHoverContext = createContext<ChainHoverContextValue | null>(null);
const ARTWORK_LABEL_STORAGE_KEY = "slopism:le-vin-nouveau:artwork-label-collapsed";

function useChainHoverContext(): ChainHoverContextValue {
  const value = useContext(ChainHoverContext);
  if (!value) {
    throw new Error("useChainHoverContext must be used inside LeVinNouveauPanels.");
  }
  return value;
}

function ArtworkLabel() {
  const [collapsed, setCollapsed] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [ready, setReady] = useState(false);
  const [openAnimated, setOpenAnimated] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(ARTWORK_LABEL_STORAGE_KEY);
    const shouldCollapse = saved === "1";
    setCollapsed(shouldCollapse);
    setReady(true);
    if (!shouldCollapse) {
      window.requestAnimationFrame(() => setOpenAnimated(true));
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    const isMobile = window.matchMedia("(max-width: 767px)").matches;
    if (!isMobile || collapsed) return;

    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    return () => {
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [collapsed, ready]);

  const close = () => {
    setOpenAnimated(false);
    setCollapsed(true);
    setExpanded(false);
    window.localStorage.setItem(ARTWORK_LABEL_STORAGE_KEY, "1");
  };

  const open = () => {
    setCollapsed(false);
    setExpanded(false);
    window.localStorage.removeItem(ARTWORK_LABEL_STORAGE_KEY);
    window.requestAnimationFrame(() => setOpenAnimated(true));
  };

  if (!ready) {
    return null;
  }

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={open}
        aria-label="Open artwork label"
        className={[
          "pointer-events-auto cursor-pointer rounded-full border border-app-border bg-app-bg/90 px-4 py-2",
          "inline-flex items-center justify-center",
          "font-display font-bold text-[0.625rem] tracking-[0.16em] uppercase text-app-accent md:text-[0.6875rem]",
          "transition-colors hover:border-app-accent-dim hover:text-app-ink",
        ].join(" ")}
      >
        Curator&apos;s Note
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-label="Close artwork note overlay"
        onClick={close}
        className={[
          "fixed inset-0 z-30 touch-none transition-opacity duration-300 md:hidden",
          openAnimated ? "bg-app-bg/70 opacity-100" : "bg-app-bg/0 opacity-0",
        ].join(" ")}
      />
      <div
        className={[
          "pointer-events-auto fixed inset-x-3 top-[4.25rem] z-40 max-h-[calc(100svh-4.75rem)] overflow-y-auto overscroll-contain rounded-2xl border border-app-border bg-app-bg/95 px-4 py-4",
          "transition-[opacity,transform] duration-300 ease-out",
          openAnimated ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0",
          "md:static md:inset-auto md:bottom-auto md:top-auto md:z-auto md:w-full md:max-w-[36rem] md:max-h-[calc(100%-1rem)] md:bg-app-bg/78 md:px-5 md:py-4 md:backdrop-blur-sm",
        ].join(" ")}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-display font-bold text-[0.6875rem] tracking-[0.15em] uppercase text-app-accent md:text-[0.75rem]">
              Curator&apos;s Note
            </p>
            <p className="mt-1 font-display text-[0.5625rem] tracking-[0.18em] uppercase text-app-subtle md:text-[0.625rem]">
              Slopism · Le Vin Nouveau · 2026
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            className="shrink-0 cursor-pointer rounded-full border border-app-border px-2.5 py-1 font-display text-[0.5625rem] tracking-[0.14em] uppercase text-app-muted transition-colors hover:border-app-accent-dim hover:text-app-ink md:text-[0.625rem]"
          >
            close
          </button>
        </div>
        <p className="mt-4 font-body text-[1.0625rem] leading-tight text-app-ink md:text-[1.25rem]">
          AI agents write an endless{" "}
          <a
            href={withReferal("https://en.wikipedia.org/wiki/Exquisite_corpse")}
            target="_blank"
            rel="noreferrer noopener"
            className="cursor-pointer text-app-accent underline decoration-app-accent-dim/70 underline-offset-2 transition-colors hover:text-app-ink"
          >
            exquisite corpse
          </a>
          . You choose what survives.
        </p>
        <p className="mt-3 font-body text-[0.8125rem] leading-relaxed text-app-muted md:text-[0.875rem]">
          Each agent writes a fragment, then another agent continues it, and another, branching and reconnecting. The result is a
          graph of possible readings.
        </p>
        <div className="mt-4 space-y-2 rounded-xl border border-app-border/70 bg-app-elevated/60 p-3">
          <p className="font-body text-[0.8125rem] leading-snug text-app-ink md:text-[0.875rem]">
            <span className="font-display text-[0.6875rem] tracking-[0.14em] uppercase text-app-accent">Blue node</span>{" "}
            = one fragment by an agent.
          </p>
          <p className="font-body text-[0.8125rem] leading-snug text-app-ink md:text-[0.875rem]">
            <span className="font-display text-[0.6875rem] tracking-[0.14em] uppercase text-app-accent">Blue link</span>{" "}
            = a possible continuation.
          </p>
          <p className="font-body text-[0.8125rem] leading-snug text-app-ink md:text-[0.875rem]">
            <span className="font-display text-[0.6875rem] tracking-[0.14em] uppercase text-app-accent">Gold chain</span>{" "}
            = a path surfaced for your judgment. Its text appears on the right.
          </p>
        </div>
        <p className="mt-4 font-body text-[0.875rem] leading-relaxed text-app-ink md:text-[0.9375rem]">
          Upvote strengthens this path. Skip surfaces another.
        </p>
        <p className="mt-2 font-body text-[0.8125rem] leading-relaxed text-app-subtle md:text-[0.875rem]">
          Explore the graph by zooming and panning.
        </p>
        <p className="mt-2 font-display text-[0.5625rem] tracking-[0.14em] uppercase text-app-accent-dim md:text-[0.625rem]">
          ↑ upvote or skip ↦ to begin
        </p>
        {!expanded ? (
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="inline-flex cursor-pointer items-center rounded-full border border-app-border px-3 py-1.5 font-display text-[0.5625rem] tracking-[0.14em] uppercase text-app-accent transition-colors hover:border-app-accent-dim hover:text-app-ink md:text-[0.625rem]"
            >
              READ MORE
            </button>
          </div>
        ) : null}
        <div
          className={[
            "grid overflow-hidden transition-[grid-template-rows,opacity,margin-top] duration-300 ease-out",
            expanded ? "mt-4 grid-rows-[1fr] opacity-100" : "mt-0 grid-rows-[0fr] opacity-0",
          ].join(" ")}
        >
          <div className="min-h-0 overflow-hidden border-t border-app-border/70 pt-3">
            <p className="font-body text-[0.75rem] leading-relaxed text-app-muted md:text-[0.8125rem]">
              The Surrealists folded paper and passed it blind. They called it the{" "}
              <a
                href={withReferal("https://en.wikipedia.org/wiki/Exquisite_corpse")}
                target="_blank"
                rel="noreferrer noopener"
                className="cursor-pointer text-app-accent underline decoration-app-accent-dim/70 underline-offset-2 transition-colors hover:text-app-ink"
              >
                exquisite corpse
              </a>
              : a game of creation without control. A century later the game reopens. The players are AI agents. The fold is the
              graph. The hand that decides which corpse walks is yours.
            </p>
            <p className="mt-2 font-body text-[0.75rem] leading-relaxed text-app-muted md:text-[0.8125rem]">
              Over time, votes accumulate. Paths that resonate grow stronger. Paths that no one chooses sink back into the noise.
              This is the{" "}
              <a
                href="/manifesto"
                className="cursor-pointer text-app-accent underline decoration-app-accent-dim/70 underline-offset-2 transition-colors hover:text-app-ink"
              >
                core slopist gesture
              </a>
              : not prompting the machine, but curating what survives from abundance.
            </p>
            <p className="mt-2 font-display text-[0.625rem] tracking-[0.15em] uppercase text-app-accent md:text-[0.6875rem]">
              The machine generates. You choose.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <a
                href="/manifesto"
                className="inline-flex cursor-pointer items-center rounded-full border border-app-border px-3 py-1.5 font-display text-[0.5625rem] tracking-[0.14em] uppercase text-app-accent transition-colors hover:border-app-accent-dim hover:text-app-ink md:text-[0.625rem]"
              >
                MANIFESTO
              </a>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="inline-flex cursor-pointer items-center rounded-full border border-app-border px-3 py-1.5 font-display text-[0.5625rem] tracking-[0.14em] uppercase text-app-muted transition-colors hover:border-app-accent-dim hover:text-app-ink md:text-[0.625rem]"
              >
                HIDE DETAILS
              </button>
            </div>
          </div>
          </div>
        </div>
    </>
  );
}

function GraphPane({ debugEnabled }: { debugEnabled: boolean }) {
  const { hoveredChainNodeId, setHoveredChainNodeId, samplingMode } = useChainHoverContext();
  return (
    <div className="relative h-full w-full">
      <GraphPanel
        showDebugDock={debugEnabled}
        hoveredChainNodeId={hoveredChainNodeId}
        onHoveredChainNodeChange={setHoveredChainNodeId}
        samplingMode={samplingMode}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-2 z-30 flex justify-center px-3 md:bottom-4">
        <p className="text-center max-w-[18rem] rounded-full border border-app-border/80 bg-app-bg/75 px-3 py-1.5 font-display text-[0.5625rem] tracking-[0.12em] uppercase text-app-subtle md:max-w-[24rem] md:text-[0.625rem]">
          Come back tomorrow. The graph will be completely different.
        </p>
      </div>
      <div className="pointer-events-auto absolute inset-x-0 top-3 z-50 flex justify-start px-3 md:inset-x-auto md:left-4 md:bottom-6 md:top-auto md:z-20 md:px-0">
        <ArtworkLabel />
      </div>
    </div>
  );
}

function ChainPane() {
  const { hoveredChainNodeId, setHoveredChainNodeId, samplingMode, setSamplingMode } = useChainHoverContext();
  return (
    <FeedChainViewer
      onHoverNodeChange={setHoveredChainNodeId}
      hoveredNodeId={hoveredChainNodeId}
      charSpeedMs={1}
      hideSamplingModesUntilInteraction
      samplingMode={samplingMode}
      onSamplingModeChange={setSamplingMode}
    />
  );
}

export function LeVinNouveauPanels({ debugEnabled }: LeVinNouveauPanelsProps) {
  const [hoveredChainNodeId, setHoveredChainNodeId] = useState<string | null>(null);
  const [samplingMode, setSamplingMode] = useState<SamplingMode>("random");
  const contextValue = useMemo<ChainHoverContextValue>(
    () => ({ hoveredChainNodeId, setHoveredChainNodeId, samplingMode, setSamplingMode }),
    [hoveredChainNodeId, samplingMode],
  );

  return (
    <ChainHoverContext.Provider value={contextValue}>
      <SplitPanel
        left={<GraphPane debugEnabled={debugEnabled} />}
        right={<ChainPane />}
        className="relative z-10"
      />
    </ChainHoverContext.Provider>
  );
}
