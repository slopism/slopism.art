"use client";

import { useEffect } from "react";
import type { MutableRefObject } from "react";
import type { GraphRenderer } from "../GraphRenderer";
import type {
  GraphAreaLabel,
  GraphTopologyData,
  OctreeCellPosition,
} from "../types";

type TopologyPoint = {
  id: string;
  x: number;
  y: number;
  z: number;
};

type RootLayers = {
  topology: GraphTopologyData | null;
  areas: GraphAreaLabel[];
};

type UseContourTopologyLayerArgs = {
  contourEnabled: boolean;
  textureEnabled: boolean;
  rendererRef: MutableRefObject<GraphRenderer | null>;
  topologyLoadedRef: MutableRefObject<boolean>;
  contourRevisionRef: MutableRefObject<number>;
  fetchRootLayers: (layers?: string[]) => Promise<RootLayers>;
};

export function useContourTopologyLayer({
  contourEnabled,
  textureEnabled,
  rendererRef,
  topologyLoadedRef,
  contourRevisionRef,
  fetchRootLayers,
}: UseContourTopologyLayerArgs): void {
  useEffect(() => {
    if (!contourEnabled && !textureEnabled) return;
    if (topologyLoadedRef.current) return;
    const renderer = rendererRef.current;
    if (!renderer) return;

    void fetchRootLayers(["topology", "areas"]).then((layers) => {
      const points = layers.topology?.scaffoldPoints ?? [];
      if (layers.topology) {
        renderer.setTopologyShellData(layers.topology, layers.areas);
        renderer.setTopologyTextureData(layers.topology, layers.areas);
      } else if (points.length > 0) {
        const contourPositions = toContourPositions(points);
        renderer.setTopologyShellPositions(contourPositions);
        renderer.setTopologyTexturePositions(contourPositions);
      } else {
        return;
      }
      topologyLoadedRef.current = true;
      contourRevisionRef.current = Number.MAX_SAFE_INTEGER;
    });
  }, [
    contourEnabled,
    textureEnabled,
    fetchRootLayers,
    rendererRef,
    topologyLoadedRef,
    contourRevisionRef,
  ]);
}

function toContourPositions(points: TopologyPoint[]): OctreeCellPosition[] {
  return points.map((point, idx) => ({
    id: point.id ?? `topology_${idx}`,
    x: point.x,
    y: point.y,
    z: point.z,
    isBoundary: false,
  }));
}
