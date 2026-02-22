"use client";

import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import type {
  GraphAreaLabel,
  GraphTopologyHeatData,
  GraphTopologyData,
  OctreeCell,
  OctreeCellPosition,
} from "../types";

type OctreeApiResponse = {
  id: string;
  level: number;
  bounds: {
    minX: number;
    minY: number;
    minZ: number;
    maxX: number;
    maxY: number;
    maxZ: number;
  };
  geometricError: number;
  centroid: { x: number; y: number; z: number };
  spread: number;
  nodeCount: number;
  activity: number;
  childIds: string[];
  layers?: string[];
  data: unknown;
};

type NodesLayer = {
  isLeaf: boolean;
  positions: Array<Omit<OctreeCellPosition, "isBoundary"> & { isBoundary?: boolean }>;
};

type TopologyLayerResponse = {
  version: number;
  bundles: Array<{
    id: string;
    a: number;
    b: number;
    count: number;
    weight: number;
    avgCredit: number;
    path: [{ x: number; y: number; z: number }, { x: number; y: number; z: number }, { x: number; y: number; z: number }];
  }>;
  scaffoldPoints: Array<{ id?: string; x: number; y: number; z: number }>;
  totalEdgeWeight: number;
};

type AreaLayerResponse = GraphAreaLabel[];
type TopologyHeatLayerResponse = {
  version: number;
  gridSize: number;
  maxFlux: number;
  cellCount: number;
  cells: Array<{
    id?: string;
    x: number;
    y: number;
    z: number;
    flux: number;
    branchiness: number;
    curation: number;
  }>;
};

type RootLayerBundle = {
  topology: GraphTopologyData | null;
  areas: GraphAreaLabel[];
  topologyHeat: GraphTopologyHeatData | null;
};

function asObject(data: unknown): Record<string, unknown> {
  if (typeof data !== "object" || data === null) return {};
  return data as Record<string, unknown>;
}

function getNodesLayer(data: Record<string, unknown>): NodesLayer {
  const nodes = data.nodes as NodesLayer | undefined;
  if (nodes && Array.isArray(nodes.positions)) {
    return nodes;
  }
  return {
    isLeaf: Boolean(data.isLeaf),
    positions: Array.isArray(data.positions) ? data.positions as NodesLayer["positions"] : [],
  };
}

function toOctreeCell(node: OctreeApiResponse): OctreeCell {
  const data = asObject(node.data);
  const nodes = getNodesLayer(data);
  return {
    id: node.id,
    level: node.level,
    centroid: node.centroid,
    spread: node.spread,
    nodeCount: node.nodeCount,
    bounds: node.bounds,
    geometricError: node.geometricError,
    childIds: node.childIds,
    positions: (nodes.positions ?? []).map((p) => ({
      ...p,
      isBoundary: p.isBoundary ?? false,
    })),
  };
}

function buildLayerParam(layers: string[]): string {
  const unique = [...new Set(layers.map((layer) => layer.trim()).filter(Boolean))];
  return encodeURIComponent(unique.join(","));
}

async function fetchRoot(layers: string[] = ["nodes"]): Promise<OctreeApiResponse | null> {
  const res = await fetch(`/api/v1/graph/tree?layers=${buildLayerParam(layers)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Octree fetch failed: ${res.status}`);
  return res.json();
}

async function fetchChild(
  id: string,
  layers: string[] = ["nodes"],
): Promise<OctreeApiResponse | null> {
  const res = await fetch(
    `/api/v1/graph/tree/${id}?layers=${buildLayerParam(layers)}`,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Octree child fetch failed: ${res.status}`);
  return res.json();
}

async function fetchRootNode(): Promise<OctreeCell | null> {
  const root = await fetchRoot(["nodes"]);
  if (!root) return null;
  return toOctreeCell(root);
}

function parseRootLayers(root: OctreeApiResponse | null): RootLayerBundle {
  if (!root) return { topology: null, areas: [], topologyHeat: null };
  const data = asObject(root.data);
  const topologyRaw = data.topology as TopologyLayerResponse | undefined;
  const topology = topologyRaw
    ? {
      version: topologyRaw.version,
      bundles: topologyRaw.bundles ?? [],
      scaffoldPoints: (topologyRaw.scaffoldPoints ?? []).map((point, idx) => ({
        id: point.id ?? `tp_${idx}`,
        x: point.x,
        y: point.y,
        z: point.z,
      })),
      totalEdgeWeight: topologyRaw.totalEdgeWeight ?? 0,
    }
    : null;
  const areasRaw = data.areas as AreaLayerResponse | undefined;
  const topologyHeatRaw = data.topologyHeat as TopologyHeatLayerResponse | undefined;
  const topologyHeat = topologyHeatRaw
    ? {
      version: topologyHeatRaw.version,
      gridSize: topologyHeatRaw.gridSize,
      maxFlux: topologyHeatRaw.maxFlux ?? 0,
      cellCount: topologyHeatRaw.cellCount ?? 0,
      cells: (topologyHeatRaw.cells ?? []).map((cell, idx) => ({
        id: cell.id ?? `heat_${idx}`,
        x: cell.x,
        y: cell.y,
        z: cell.z,
        flux: cell.flux,
        branchiness: cell.branchiness,
        curation: cell.curation,
      })),
    }
    : null;
  return {
    topology,
    areas: Array.isArray(areasRaw) ? areasRaw : [],
    topologyHeat,
  };
}

export function useGraphData() {
  const rootQuery = useQuery({
    queryKey: ["octree", "root"],
    queryFn: fetchRootNode,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });
  const stableFetchChild = useCallback(
    async (id: string, layers: string[] = ["nodes"]) => {
      const node = await fetchChild(id, layers);
      if (!node) return null;
      return toOctreeCell(node);
    },
    [],
  );
  const stableFetchRootLayers = useCallback(
    async (layers: string[] = ["topology", "areas", "topologyHeat"]) => {
      const root = await fetchRoot(layers);
      return parseRootLayers(root);
    },
    [],
  );

  return {
    root: rootQuery.data ?? null,
    isLoading: rootQuery.isLoading,
    isError: rootQuery.isError,
    refetch: rootQuery.refetch,
    fetchChild: stableFetchChild,
    fetchRootLayers: stableFetchRootLayers,
  };
}
