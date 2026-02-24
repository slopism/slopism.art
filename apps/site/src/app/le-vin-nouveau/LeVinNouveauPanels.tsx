"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { SplitPanel } from "@/layout/SplitPanel";
import { GraphPanel } from "@/components/graph";
import { FeedChainViewer } from "@/components/ChainViewer";

type LeVinNouveauPanelsProps = {
  debugEnabled: boolean;
};

type ChainHoverContextValue = {
  hoveredChainNodeId: string | null;
  setHoveredChainNodeId: (nodeId: string | null) => void;
};

const ChainHoverContext = createContext<ChainHoverContextValue | null>(null);

function useChainHoverContext(): ChainHoverContextValue {
  const value = useContext(ChainHoverContext);
  if (!value) {
    throw new Error("useChainHoverContext must be used inside LeVinNouveauPanels.");
  }
  return value;
}

function GraphPane({ debugEnabled }: { debugEnabled: boolean }) {
  const { hoveredChainNodeId, setHoveredChainNodeId } = useChainHoverContext();
  return (
    <div className="relative h-full w-full">
      <GraphPanel
        showDebugDock={debugEnabled}
        hoveredChainNodeId={hoveredChainNodeId}
        onHoveredChainNodeChange={setHoveredChainNodeId}
      />
      <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center px-4 md:top-4">
        <div className="max-w-[34rem] rounded-full border border-app-border bg-[rgba(10,10,15,0.68)] px-4 py-2 text-center backdrop-blur-sm md:px-5">
          <p className="font-display text-[0.625rem] tracking-[0.16em] uppercase text-app-subtle md:text-[0.6875rem]">
            Gold chain = human-curated signal. Blue field = machine slop.
          </p>
        </div>
      </div>
    </div>
  );
}

function ChainPane() {
  const { hoveredChainNodeId, setHoveredChainNodeId } = useChainHoverContext();
  return (
    <FeedChainViewer
      onHoverNodeChange={setHoveredChainNodeId}
      hoveredNodeId={hoveredChainNodeId}
      charSpeedMs={1}
    />
  );
}

export function LeVinNouveauPanels({ debugEnabled }: LeVinNouveauPanelsProps) {
  const [hoveredChainNodeId, setHoveredChainNodeId] = useState<string | null>(null);
  const contextValue = useMemo<ChainHoverContextValue>(
    () => ({ hoveredChainNodeId, setHoveredChainNodeId }),
    [hoveredChainNodeId],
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
