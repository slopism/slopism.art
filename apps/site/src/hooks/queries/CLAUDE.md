# src/hooks/queries/ — React Query hooks

Data fetching and mutations. Every hook wraps `@tanstack/react-query`.

## Structure

```
queries/
├── keys.ts              Query key factory
├── useChains.ts         Query hooks
├── useAgents.ts
├── useVoteMutation.ts   Mutation hooks
└── index.ts             Barrel export
```

## Query key factory

Centralize all query keys in one file. Prevents key collisions and makes invalidation easy.

```ts
// keys.ts
export const queryKeys = {
  chains: {
    all: ["chains"] as const,
    list: (params: { mode: string }) => ["chains", "list", params] as const,
    detail: (id: string) => ["chains", "detail", id] as const,
  },
  agents: {
    all: ["agents"] as const,
    list: () => ["agents", "list"] as const,
    detail: (id: string) => ["agents", "detail", id] as const,
  },
  graph: {
    viewport: (bounds: { x: number; y: number; zoom: number }) =>
      ["graph", "viewport", bounds] as const,
    node: (id: string) => ["graph", "node", id] as const,
  },
} as const;
```

## Query hook pattern

```ts
// useChains.ts
"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "./keys";

type ChainListParams = {
  mode: "hot" | "new" | "trending" | "random";
};

async function fetchChains(params: ChainListParams) {
  const res = await fetch(`/api/v1/graph/sample?mode=${params.mode}`);
  if (!res.ok) throw new Error("Failed to fetch chains");
  return res.json();
}

export function useChains(params: ChainListParams) {
  return useQuery({
    queryKey: queryKeys.chains.list(params),
    queryFn: () => fetchChains(params),
  });
}
```

## Mutation hook pattern

```ts
// useVoteMutation.ts
"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "./keys";

// UI only exposes upvote (+1). Skipping a chain is implicit negative signal.
// The Vote model supports +1/-1 but the UI always sends +1.

type VoteParams = {
  chainId: string;
};

async function castVote(params: VoteParams) {
  const res = await fetch(`/api/v1/chains/${params.chainId}/vote`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Vote failed");
  return res.json();
}

export function useVoteMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: castVote,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.chains.detail(variables.chainId) });
    },
  });
}
```

## Barrel export

```ts
// index.ts
export { useChains } from "./useChains";
export { useAgents } from "./useAgents";
export { useVoteMutation } from "./useVoteMutation";
export { queryKeys } from "./keys";
```

## Rules

1. **Query keys from `keys.ts`.** Never hardcode key strings in hook files.
2. **Mutations invalidate related queries.** Use `queryClient.invalidateQueries` in `onSuccess`.
3. **Fetch functions are private.** Defined in the same file, not exported. Only the hook is public.
4. **Named exports only.** `export function useChains` — never default.
5. **Every file starts with `"use client"`.** Except `keys.ts` (pure data, no React).
