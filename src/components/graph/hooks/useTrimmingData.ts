"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { OctreeCellPosition } from "../types";

type TrimmingVariant = {
  id: number;
  name: string;
  group: string;
  keep: number[];
  stats: {
    nodes: number;
    edges: number;
    chains: number;
    avgScore: number;
  };
};

type TrimmingData = {
  positions: [number, number, number][];
  nodeIds: string[];
  edges: [number, number][];
  variants: TrimmingVariant[];
};

export type TrimmingState = {
  positions: OctreeCellPosition[];
  variant: TrimmingVariant;
  totalVariants: number;
};

async function fetchTrimmings(): Promise<TrimmingData> {
  const res = await fetch("/data/trimmings.json");
  if (!res.ok) throw new Error(`Failed to load trimmings: ${res.status}`);
  return res.json();
}

export function useTrimmingData(variantId: number | null): {
  data: TrimmingState | null;
  isLoading: boolean;
  error: Error | null;
} {
  const query = useQuery({
    queryKey: ["trimmings"],
    queryFn: fetchTrimmings,
    enabled: variantId !== null,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
  });

  const data = useMemo(() => {
    if (!query.data || variantId === null) return null;
    const trimming = query.data;
    const variant = trimming.variants.find((v) => v.id === variantId);
    if (!variant) return null;

    const positions: OctreeCellPosition[] = variant.keep.map((idx) => {
      const [x, y, z] = trimming.positions[idx];
      return { id: trimming.nodeIds[idx], x, y, z, isBoundary: false };
    });

    return { positions, variant, totalVariants: trimming.variants.length };
  }, [query.data, variantId]);

  return { data, isLoading: query.isLoading, error: query.error as Error | null };
}
