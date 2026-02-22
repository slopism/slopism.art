"use client";

import { useEffect } from "react";
import type { MutableRefObject } from "react";
import type { GraphRenderer } from "../GraphRenderer";
import type {
  GraphAreaLabel,
  GraphTopologyHeatData,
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
  topologyHeat: GraphTopologyHeatData | null;
};

type UseContourTopologyLayerArgs = {
  contourEnabled: boolean;
  textureEnabled: boolean;
  volumeEnabled: boolean;
  dissolveVolumeEnabled: boolean;
  rendererRef: MutableRefObject<GraphRenderer | null>;
  topologyLoadedRef: MutableRefObject<boolean>;
  contourRevisionRef: MutableRefObject<number>;
  fetchRootLayers: (layers?: string[]) => Promise<RootLayers>;
};

export function useContourTopologyLayer({
  contourEnabled,
  textureEnabled,
  volumeEnabled = false,
  dissolveVolumeEnabled = false,
  rendererRef,
  topologyLoadedRef,
  contourRevisionRef,
  fetchRootLayers,
}: UseContourTopologyLayerArgs): void {
  const volume = Boolean(volumeEnabled || dissolveVolumeEnabled);
  useEffect(() => {
    if (!contourEnabled && !textureEnabled && !volume) return;
    const renderer = rendererRef.current;
    if (!renderer) return;

    void fetchRootLayers(["topology", "areas", "topologyHeat"]).then((layers) => {
      const points = layers.topology?.scaffoldPoints ?? [];
      if (layers.topology) {
        renderer.setTopologyShellData(layers.topology, layers.areas);
        renderer.setTopologyTextureData(layers.topology, layers.areas);
        if (layers.topologyHeat && layers.topologyHeat.cells.length > 0) {
          renderer.setTopologyVolumeData(layers.topologyHeat);
        } else if (points.length > 0) {
          renderer.setTopologyVolumePositions(toContourPositions(points));
        } else {
          renderer.setTopologyVolumeData(null);
        }
      } else if (points.length > 0) {
        const contourPositions = toContourPositions(points);
        renderer.setTopologyShellPositions(contourPositions);
        renderer.setTopologyTexturePositions(contourPositions);
        renderer.setTopologyVolumePositions(contourPositions);
      } else {
        return;
      }
      topologyLoadedRef.current = true;
      contourRevisionRef.current = Number.MAX_SAFE_INTEGER;
    });
  }, [
    contourEnabled,
    textureEnabled,
    volume,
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
