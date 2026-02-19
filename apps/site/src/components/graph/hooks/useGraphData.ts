"use client";

import { useQuery } from "@tanstack/react-query";
import type { OctreeCell, OctreeCellPosition } from "../types";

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
  data: { isLeaf: boolean; positions: Array<Omit<OctreeCellPosition, "isBoundary"> & { isBoundary?: boolean }> };
};

function toOctreeCell(node: OctreeApiResponse): OctreeCell {
  return {
    id: node.id,
    level: node.level,
    centroid: node.centroid,
    spread: node.spread,
    nodeCount: node.nodeCount,
    bounds: node.bounds,
    geometricError: node.geometricError,
    childIds: node.childIds,
    positions: (node.data?.positions ?? []).map((p) => ({
      ...p,
      isBoundary: p.isBoundary ?? false,
    })),
  };
}

async function fetchRoot(): Promise<OctreeCell | null> {
  const res = await fetch("/api/v1/graph/tree");
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Octree fetch failed: ${res.status}`);
  const json: OctreeApiResponse = await res.json();
  return toOctreeCell(json);
}

async function fetchChild(id: string): Promise<OctreeCell | null> {
  const res = await fetch(`/api/v1/graph/tree/${id}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Octree child fetch failed: ${res.status}`);
  const json: OctreeApiResponse = await res.json();
  return toOctreeCell(json);
}

export function useGraphData() {
  const rootQuery = useQuery({
    queryKey: ["octree", "root"],
    queryFn: fetchRoot,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });

  return {
    root: rootQuery.data ?? null,
    isLoading: rootQuery.isLoading,
    isError: rootQuery.isError,
    refetch: rootQuery.refetch,
    fetchChild,
  };
}
