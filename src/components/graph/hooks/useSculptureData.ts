"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { OctreeCellPosition } from "../types";

type SculptureVariant = {
  id: number;
  name: string;
  params: Record<string, unknown>;
  keep: number[];
};

type SculptureData = {
  positions: [number, number, number][];
  nodeIds: string[];
  edges: [number, number][];
  variants: SculptureVariant[];
};

export type SculptureState = {
  positions: OctreeCellPosition[];
  variant: SculptureVariant;
  totalVariants: number;
};

async function fetchSculptures(): Promise<SculptureData> {
  const res = await fetch("/data/sculptures.json");
  if (!res.ok) throw new Error(`Failed to load sculptures: ${res.status}`);
  return res.json();
}

export function useSculptureData(variantId: number | null): {
  data: SculptureState | null;
  isLoading: boolean;
  error: Error | null;
} {
  const query = useQuery({
    queryKey: ["sculptures"],
    queryFn: fetchSculptures,
    enabled: variantId !== null,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
  });

  const data = useMemo(() => {
    if (!query.data || variantId === null) return null;
    const sculpture = query.data;
    const variant = sculpture.variants.find((v) => v.id === variantId);
    if (!variant) return null;

    const positions: OctreeCellPosition[] = variant.keep.map((idx) => {
      const [x, y, z] = sculpture.positions[idx];
      return {
        id: sculpture.nodeIds[idx],
        x,
        y,
        z,
        isBoundary: false,
      };
    });

    return {
      positions,
      variant,
      totalVariants: sculpture.variants.length,
    };
  }, [query.data, variantId]);

  return { data, isLoading: query.isLoading, error: query.error as Error | null };
}
