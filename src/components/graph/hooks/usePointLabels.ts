"use client";

import { useQuery } from "@tanstack/react-query";
import { getPointLabels } from "@/lib/staticData";

export type PointLabelResponse = {
  id: string;
  text: string;
  x: number;
  y: number;
  z: number;
};

async function fetchPointLabels(ids: string[]): Promise<PointLabelResponse[]> {
  if (ids.length === 0) return [];
  const json = await getPointLabels(ids);
  return json.labels ?? [];
}

export function usePointLabels(ids: string[]) {
  const normalized = [...ids].sort();
  const key = normalized.join(",");
  return useQuery({
    queryKey: ["graph", "point-labels", key],
    queryFn: () => fetchPointLabels(normalized),
    enabled: normalized.length > 0,
    staleTime: 10_000,
    gcTime: 60_000,
    retry: 1,
  });
}
