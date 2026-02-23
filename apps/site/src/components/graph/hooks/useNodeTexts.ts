"use client";

import { useQuery } from "@tanstack/react-query";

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
  const params = new URLSearchParams({
    ids: ids.join(","),
    mode,
  });
  const res = await fetch(`/api/v1/graph/nodes/text?${params.toString()}`);
  if (!res.ok) throw new Error(`Node text fetch failed: ${res.status}`);
  const json = await res.json() as { labels: NodeTextResponse[] };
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
