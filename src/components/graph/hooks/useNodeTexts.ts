"use client";

import { useQuery } from "@tanstack/react-query";
import { getNodeTexts } from "@/lib/staticData";

export type NodeTextMode = "snippet" | "full";
export type NodeTextResponse = {
  id: string;
  text: string;
  x: number;
  y: number;
  z: number;
};

async function fetchNodeTexts(
  ids: string[],
  mode: NodeTextMode,
): Promise<NodeTextResponse[]> {
  if (ids.length === 0) return [];
  const json = await getNodeTexts(ids, mode);
  return json.labels ?? [];
}

export function useNodeTexts(ids: string[] | null | undefined, mode: NodeTextMode) {
  const normalized = [...(ids ?? [])].sort();
  const key = normalized.join(",");
  return useQuery({
    queryKey: ["graph", "node-texts", mode, key],
    queryFn: () => fetchNodeTexts(normalized, mode),
    enabled: normalized.length > 0,
    staleTime: mode === "snippet" ? 15_000 : 8_000,
    gcTime: 60_000,
    retry: 1,
  });
}
