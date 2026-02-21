"use client";

import { useEffect } from "react";
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type {
  ChainNodeTelemetry,
  GraphRenderer,
  GraphTelemetry,
} from "../GraphRenderer";
import { LABEL_POLL_MS, TELEMETRY_POLL_MS } from "./config";

type UseGraphRuntimePollingArgs = {
  rendererRef: MutableRefObject<GraphRenderer | null>;
  setFocusIds: Dispatch<SetStateAction<string[]>>;
  setTelemetry: Dispatch<SetStateAction<GraphTelemetry | null>>;
  setChainTelemetry: Dispatch<SetStateAction<ChainNodeTelemetry[]>>;
};

export function useGraphRuntimePolling({
  rendererRef,
  setFocusIds,
  setTelemetry,
  setChainTelemetry,
}: UseGraphRuntimePollingArgs): void {
  useEffect(() => {
    const timer = setInterval(() => {
      const renderer = rendererRef.current;
      if (!renderer) return;
      const ids = renderer.getFocusNodeIds(7);
      const next = ids.join("|");
      setFocusIds((prev) => (prev.join("|") === next ? prev : ids));
    }, LABEL_POLL_MS);
    return () => clearInterval(timer);
  }, [rendererRef, setFocusIds]);

  useEffect(() => {
    const timer = setInterval(() => {
      const renderer = rendererRef.current;
      if (!renderer) return;
      setTelemetry(renderer.getTelemetry());
      setChainTelemetry(renderer.getVisibleChainTelemetry());
    }, TELEMETRY_POLL_MS);
    return () => clearInterval(timer);
  }, [rendererRef, setTelemetry, setChainTelemetry]);
}
