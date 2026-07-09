"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { GraphPanel } from "@/components/graph";
import { FeedChainViewer } from "@/components/ChainViewer";
import type { GraphFocusWindow } from "@/components/graph/GraphRenderer";
import { useSculptureData } from "@/components/graph/hooks/useSculptureData";
import { useTrimmingData } from "@/components/graph/hooks/useTrimmingData";
import type { OctreeCellPosition } from "@/components/graph/types";
import { withReferal } from "@/lib/links";
import { computeFocusWindow, FULL_FOCUS_WINDOW, windowsMatch } from "./focusWindow";
import type { ChainCandidateResponse } from "@/lib/chainTypes";

type ChainHoverContextValue = {
  hoveredChainNodeId: string | null;
  setHoveredChainNodeId: (nodeId: string | null) => void;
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
    const isMobile = window.matchMedia("(max-width: 767px)").matches;
    const shouldCollapse = saved === null ? isMobile : saved === "1";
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
    window.localStorage.setItem(ARTWORK_LABEL_STORAGE_KEY, "0");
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
          . The surviving paths are now preserved as a static archive.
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
          The live voting period is closed. You can still browse the frozen graph, but this static edition can no longer be voted on.
        </p>
        <p className="mt-2 font-body text-[0.8125rem] leading-relaxed text-app-subtle md:text-[0.875rem]">
          Explore the graph by zooming and panning.
        </p>
        <p className="mt-2 font-display text-[0.5625rem] tracking-[0.14em] uppercase text-app-accent-dim md:text-[0.625rem]">
          Static archive · voting closed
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
              During the live phase, votes accumulated and paths that resonated grew stronger while unchosen paths sank back into the noise.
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
              The machine generated. The human chose.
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

function GraphPane(
  {
    focusWindow,
    sculpturePositions,
    initialChain,
  }: {
    focusWindow: GraphFocusWindow;
    sculpturePositions: OctreeCellPosition[] | null;
    initialChain?: ChainCandidateResponse;
  },
) {
  const { hoveredChainNodeId, setHoveredChainNodeId } = useChainHoverContext();
  return (
    <div className="relative h-full w-full">
      <GraphPanel
        hoveredChainNodeId={hoveredChainNodeId}
        onHoveredChainNodeChange={setHoveredChainNodeId}
        focusWindow={focusWindow}
        sculpturePositions={sculpturePositions}
        initialChain={initialChain}
      />
      {!sculpturePositions && (
        <div className="pointer-events-auto absolute inset-x-0 top-3 z-50 flex justify-start px-3 md:inset-x-auto md:left-4 md:bottom-6 md:top-auto md:z-20 md:px-0">
          <ArtworkLabel />
        </div>
      )}
    </div>
  );
}

function ChainPane({
  initialChain,
  readOnly = false,
}: {
  initialChain?: ChainCandidateResponse;
  readOnly?: boolean;
}) {
  const { hoveredChainNodeId, setHoveredChainNodeId } = useChainHoverContext();
  return (
    <FeedChainViewer
      onHoverNodeChange={setHoveredChainNodeId}
      hoveredNodeId={hoveredChainNodeId}
      charSpeedMs={1}
      initialChain={initialChain}
      readOnly={readOnly}
    />
  );
}

function BrowseOverlay({
  label,
  variantId,
  variantName,
  totalVariants,
  nodeCount,
  extraInfo,
  onPrev,
  onNext,
}: {
  label: string;
  variantId: number;
  variantName: string;
  totalVariants: number;
  nodeCount: number;
  extraInfo?: string;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div className="pointer-events-auto absolute inset-x-0 top-3 z-50 flex justify-center px-3">
      <div className="flex items-center gap-3 rounded-full border border-app-border/70 bg-app-bg/85 px-4 py-2 backdrop-blur-sm">
        <button
          type="button"
          onClick={onPrev}
          className="cursor-pointer font-display text-[0.75rem] text-app-muted transition-colors hover:text-app-ink"
        >
          ←
        </button>
        <div className="text-center">
          <p className="font-display text-[0.6875rem] tracking-[0.14em] uppercase text-app-accent">
            {label} {variantId}/{totalVariants}
          </p>
          <p className="font-body text-[0.625rem] text-app-muted">
            {variantName} · {nodeCount.toLocaleString()} nodes
          </p>
          {extraInfo && (
            <p className="font-body text-[0.5625rem] text-app-subtle">
              {extraInfo}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onNext}
          className="cursor-pointer font-display text-[0.75rem] text-app-muted transition-colors hover:text-app-ink"
        >
          →
        </button>
      </div>
    </div>
  );
}

export function LeVinNouveauPanels({
  initialChain,
  readOnly = false,
}: {
  initialChain?: ChainCandidateResponse;
  readOnly?: boolean;
} = {}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const chainPaneRef = useRef<HTMLDivElement>(null);
  const [hoveredChainNodeId, setHoveredChainNodeId] = useState<string | null>(null);
  const [focusWindow, setFocusWindow] = useState<GraphFocusWindow>(FULL_FOCUS_WINDOW);
  const contextValue = useMemo<ChainHoverContextValue>(
    () => ({ hoveredChainNodeId, setHoveredChainNodeId }),
    [hoveredChainNodeId],
  );

  // Sculpture / trimming browsing
  const searchParams = useSearchParams();
  const router = useRouter();

  const variantParam = searchParams?.get("variant") ?? null;
  const sculptureVariant = variantParam ? parseInt(variantParam, 10) : null;
  const isSculptureMode = sculptureVariant !== null && !Number.isNaN(sculptureVariant);
  const { data: sculptureData } = useSculptureData(isSculptureMode ? sculptureVariant : null);

  const trimmingParam = searchParams?.get("trimming") ?? null;
  const trimmingVariant = trimmingParam ? parseInt(trimmingParam, 10) : null;
  const isTrimmingMode = !isSculptureMode && trimmingVariant !== null && !Number.isNaN(trimmingVariant);
  const { data: trimmingData } = useTrimmingData(isTrimmingMode ? trimmingVariant : null);

  const isBrowseMode = isSculptureMode || isTrimmingMode;
  const browsePositions = sculptureData?.positions ?? trimmingData?.positions ?? null;

  const navigateVariant = useCallback(
    (delta: number) => {
      if (isSculptureMode && sculptureData) {
        const next = Math.max(1, Math.min(sculptureData.totalVariants, sculptureVariant! + delta));
        router.replace(`?variant=${next}`, { scroll: false });
      } else if (isTrimmingMode && trimmingData) {
        const next = Math.max(1, Math.min(trimmingData.totalVariants, trimmingVariant! + delta));
        router.replace(`?trimming=${next}`, { scroll: false });
      }
    },
    [isSculptureMode, sculptureVariant, sculptureData, isTrimmingMode, trimmingVariant, trimmingData, router],
  );

  // Keyboard nav: left/right arrows
  useEffect(() => {
    if (!isBrowseMode) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); navigateVariant(-1); }
      if (e.key === "ArrowRight") { e.preventDefault(); navigateVariant(1); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [isBrowseMode, navigateVariant]);

  useEffect(() => {
    const viewport = viewportRef.current;
    const chainPane = chainPaneRef.current;
    if (!viewport || !chainPane) return;

    let rafId = 0;
    const recompute = () => {
      rafId = 0;
      const next = computeFocusWindow(
        viewport.getBoundingClientRect(),
        chainPane.getBoundingClientRect(),
      );
      setFocusWindow((prev) => (windowsMatch(prev, next) ? prev : next));
    };
    const schedule = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(recompute);
    };

    schedule();
    const observer = new ResizeObserver(schedule);
    observer.observe(viewport);
    observer.observe(chainPane);
    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("orientationchange", schedule, { passive: true });

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("orientationchange", schedule);
    };
  }, []);

  return (
    <ChainHoverContext.Provider value={contextValue}>
      <section
        ref={viewportRef}
        className="relative z-10 mt-[3.75rem] h-[calc(100svh-3.75rem)] w-full overflow-hidden"
      >
        <div className="absolute inset-0">
          <GraphPane
            focusWindow={focusWindow}
            sculpturePositions={browsePositions}
            initialChain={initialChain}
          />
        </div>
        {isSculptureMode && sculptureData && (
          <BrowseOverlay
            label="Variant"
            variantId={sculptureVariant!}
            variantName={sculptureData.variant.name}
            totalVariants={sculptureData.totalVariants}
            nodeCount={sculptureData.positions.length}
            onPrev={() => navigateVariant(-1)}
            onNext={() => navigateVariant(1)}
          />
        )}
        {isTrimmingMode && trimmingData && (
          <BrowseOverlay
            label="Trimming"
            variantId={trimmingVariant!}
            variantName={trimmingData.variant.name}
            totalVariants={trimmingData.totalVariants}
            nodeCount={trimmingData.positions.length}
            extraInfo={[
              trimmingData.variant.stats.chains ? `${trimmingData.variant.stats.chains.toLocaleString()} chains` : null,
              `${trimmingData.variant.stats.edges.toLocaleString()} edges`,
              typeof trimmingData.variant.stats.avgScore === "number"
                ? `avg ${trimmingData.variant.stats.avgScore.toFixed(1)}`
                : null,
            ].filter(Boolean).join(" · ")}
            onPrev={() => navigateVariant(-1)}
            onNext={() => navigateVariant(1)}
          />
        )}
        {!isBrowseMode && (
          <div className="pointer-events-none absolute inset-0 z-40">
            <aside
              ref={chainPaneRef}
              className={[
                "pointer-events-auto absolute inset-x-0 bottom-0 h-[58svh] min-h-[18rem] max-h-[76svh]",
                "overflow-hidden bg-gradient-to-b from-app-bg/0 via-app-bg/34 to-app-bg/78 backdrop-blur-md",
                "supports-[backdrop-filter]:via-app-bg/22 supports-[backdrop-filter]:to-app-bg/38",
                "md:inset-y-0 md:right-0 md:left-auto md:h-auto md:w-[min(40vw,31rem)] md:min-h-0 md:max-h-none md:rounded-2xl md:chain-pane-left-taper",
                "md:bg-gradient-to-r md:from-app-bg/0 md:via-app-bg/34 md:via-42% md:to-app-bg",
                "md:supports-[backdrop-filter]:via-app-bg/28 md:supports-[backdrop-filter]:to-app-bg/72",
              ].join(" ")}
            >
              <ChainPane initialChain={initialChain} readOnly={readOnly} />
            </aside>
          </div>
        )}
      </section>
    </ChainHoverContext.Provider>
  );
}
