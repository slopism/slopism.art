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

/** Reject coordinate values that are clearly diverged from the simulation.
 *  Legit layout spread is ~500 units; 1e4 gives 20x headroom. */
function isFiniteCoord(v: number): boolean {
  return Number.isFinite(v) && Math.abs(v) < 1e4;
}

function toOctreeCell(node: OctreeApiResponse): OctreeCell {
  const data = asObject(node.data);
  const nodes = getNodesLayer(data);

  // Sanitize bounds: if any bound is extreme, replace with a safe default
  // computed from the actual positions in this cell
  let bounds = node.bounds;
  let centroid = node.centroid;
  let spread = node.spread;
  let geometricError = node.geometricError;

  const boundsOk =
    isFiniteCoord(bounds.minX) && isFiniteCoord(bounds.maxX) &&
    isFiniteCoord(bounds.minY) && isFiniteCoord(bounds.maxY) &&
    isFiniteCoord(bounds.minZ) && isFiniteCoord(bounds.maxZ);

  if (!boundsOk) {
    // Recompute from actual position data in this cell
    const positions = (nodes.positions ?? []).filter(
      (p) => isFiniteCoord(p.x) && isFiniteCoord(p.y) && isFiniteCoord(p.z),
    );
    if (positions.length > 0) {
      let mnX = Infinity, mxX = -Infinity;
      let mnY = Infinity, mxY = -Infinity;
      let mnZ = Infinity, mxZ = -Infinity;
      for (const p of positions) {
        if (p.x < mnX) mnX = p.x; if (p.x > mxX) mxX = p.x;
        if (p.y < mnY) mnY = p.y; if (p.y > mxY) mxY = p.y;
        if (p.z < mnZ) mnZ = p.z; if (p.z > mxZ) mxZ = p.z;
      }
      bounds = { minX: mnX, minY: mnY, minZ: mnZ, maxX: mxX, maxY: mxY, maxZ: mxZ };
      centroid = {
        x: (mnX + mxX) / 2,
        y: (mnY + mxY) / 2,
        z: (mnZ + mxZ) / 2,
      };
      const dx = mxX - mnX, dy = mxY - mnY, dz = mxZ - mnZ;
      spread = Math.sqrt(dx * dx + dy * dy + dz * dz) / 2;
      geometricError = spread;
    } else {
      bounds = { minX: -1, minY: -1, minZ: -1, maxX: 1, maxY: 1, maxZ: 1 };
      centroid = { x: 0, y: 0, z: 0 };
      spread = 1;
      geometricError = 1;
    }
  }

  return {
    id: node.id,
    level: node.level,
    centroid,
    spread,
    nodeCount: node.nodeCount,
    bounds,
    geometricError,
    childIds: node.childIds,
    positions: (nodes.positions ?? [])
      .filter((p) => isFiniteCoord(p.x) && isFiniteCoord(p.y) && isFiniteCoord(p.z))
      .map((p) => ({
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
      bundles: (topologyRaw.bundles ?? []).filter((b) =>
        b.path.every((p) => isFiniteCoord(p.x) && isFiniteCoord(p.y) && isFiniteCoord(p.z)),
      ),
      scaffoldPoints: (topologyRaw.scaffoldPoints ?? [])
        .filter((p) => isFiniteCoord(p.x) && isFiniteCoord(p.y) && isFiniteCoord(p.z))
        .map((point, idx) => ({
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
      cells: (topologyHeatRaw.cells ?? [])
        .filter((c) => isFiniteCoord(c.x) && isFiniteCoord(c.y) && isFiniteCoord(c.z))
        .map((cell, idx) => ({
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
    areas: Array.isArray(areasRaw)
      ? areasRaw.filter((a) => isFiniteCoord(a.x) && isFiniteCoord(a.y) && isFiniteCoord(a.z))
      : [],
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
