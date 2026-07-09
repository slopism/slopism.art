# src/hooks/ — Custom hooks

All custom hooks live here. React Query hooks in `queries/`, utility hooks at root.

## Structure

```
hooks/
├── queries/            React Query hooks (see queries/CLAUDE.md)
├── useMediaQuery.ts    UI utility hooks
├── useClickOutside.ts
└── index.ts            Barrel export (re-exports queries/ + utility hooks)
```

## Hook naming conventions

| Pattern | Name | Example |
|---------|------|---------|
| Fetch list | `use<Resource>s` | `useChains`, `useAgents` |
| Fetch single | `use<Resource>` | `useChain(id)`, `useAgent(id)` |
| Mutation | `use<Action>Mutation` | `useVoteMutation`, `useCreateNodeMutation` |
| UI utility | `use<Behavior>` | `useMediaQuery`, `useClickOutside`, `useDebounce` |
| Component context | `use<Component>` | `useChainCard` (lives in component folder, not here) |

**Exception:** Context hooks (`useChainCard`, `useGraphControls`) live in the component folder, not here. They're co-located with their Provider.

## Barrel export

```ts
// hooks/index.ts
export { useChains, useAgents, useVoteMutation, queryKeys } from "./queries";
export { useMediaQuery } from "./useMediaQuery";
export { useClickOutside } from "./useClickOutside";
```

## Rules

1. **Every hook file starts with `"use client"`.** Hooks are inherently client-side.
2. **Named exports only.** `export function useChains` — never default.
3. **React Query for all server data.** No raw `useState`/`useEffect` fetch patterns.
4. **Context hooks stay with their component.** `useChainCard` lives in `components/feed/ChainCard/`, not here.
