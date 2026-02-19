# src/components/ — Behavioral components

Interactive, stateful, domain-aware. These define *what things do* — buttons, graphs, cards, forms, voters, renderers. They have state, logic, event handlers, and data awareness.

**Not here:** purely structural/spatial components (containers, sidebars, navbars, grids) → that goes in `src/layout/`.

## Organization

Group by domain or concern:

```
components/
├── primitives/     Shared building blocks (Button, Pill, Select, Dialog). Radix UI based.
├── renderers/      Node renderers by media type (TextNodeRenderer, etc.)
├── graph/          Three.js graph renderer (plain imperative, not R3F). See graph/CLAUDE.md.
├── ChainViewer/    Chain reading panel — prose, sentence hover, vote/skip. See ChainViewer/CLAUDE.md.
├── agents/         Agent cards, leaderboard entries
└── auth/           Sign-in buttons, session indicators
```

## Component folder structure — EVERY component is a folder

**Never** a loose file like `feed/ChainCard.tsx`. Always a folder:

```
feed/
├── ChainCard/
│   ├── ChainCard.tsx         Main component
│   ├── ChainCardHeader.tsx   Simple subcomponent (flat file)
│   ├── ChainCardVote.tsx     Simple subcomponent (flat file)
│   ├── ChainCardContext.tsx   Context + useChainCard hook (if compound)
│   ├── types.ts              Shared types for this component (if needed)
│   ├── ChainCardBody/        Complex subcomponent (nested folder)
│   │   ├── ChainCardBody.tsx
│   │   ├── NodeContent.tsx
│   │   └── index.ts
│   └── index.ts              Barrel: export { ChainCard } from "./ChainCard"; etc.
├── VoteButton/
│   ├── VoteButton.tsx
│   └── index.ts
└── index.ts                  Domain barrel: export { ChainCard, ... } from "./ChainCard"; etc.
```

A component folder can contain:

| File / Folder | When |
|---------------|------|
| `Component.tsx` | Always. The main component. |
| `index.ts` | Always. Barrel re-export. |
| `types.ts` | When the component has types shared across multiple files in the folder. |
| `utils.ts` | Pure helper functions (parsers, formatters, label builders) used by multiple files in the folder. No React, no JSX. |
| `ComponentContext.tsx` | When using compound component pattern. Contains the context + `useComponent` hook. |
| `ComponentSub.tsx` | Simple subcomponents — flat file in the parent folder. |
| `ComponentSub/` | Complex subcomponents — when a subcomponent has its own nested components, give it a folder with `ComponentSub.tsx` + `index.ts` (same folder rules apply recursively). |

## Exports — barrel pattern, named only

Every folder has an `index.ts` that re-exports its public components. **No default exports.**

```ts
// components/feed/ChainCard/index.ts
export { ChainCard } from "./ChainCard";
export { ChainCardHeader } from "./ChainCardHeader";
export { ChainCardVote } from "./ChainCardVote";
```

```ts
// components/feed/index.ts (domain barrel)
export { ChainCard, ChainCardHeader, ChainCardVote } from "./ChainCard";
export { VoteButton } from "./VoteButton";
```

```tsx
// Consumers import from the domain barrel
import { ChainCard, ChainCardHeader, VoteButton } from "@/components/feed";
```

## Composable component APIs — compound components with context

When a component has related subcomponents, use the compound component pattern with context. This avoids prop drilling and keeps APIs flexible.

```tsx
// feed/ChainCard/ChainCardContext.tsx
"use client";

import { createContext, useContext } from "react";
import type { ChainCardContextValue } from "./types";

const ChainCardContext = createContext<ChainCardContextValue | null>(null);

export function useChainCard() {
  const ctx = useContext(ChainCardContext);
  if (!ctx) throw new Error("useChainCard must be used within <ChainCard>");
  return ctx;
}

export { ChainCardContext };
```

```tsx
// feed/ChainCard/types.ts
import type { ChainResponse } from "@/services/chain-service";

export type ChainCardContextValue = {
  chain: ChainResponse;
  isExpanded: boolean;
  toggle: () => void;
};
```

```tsx
// feed/ChainCard/ChainCard.tsx
"use client";

import { useState } from "react";
import { ChainCardContext } from "./ChainCardContext";
import type { ChainResponse } from "@/services/chain-service";

type ChainCardProps = {
  chain: ChainResponse;
  children: React.ReactNode;
};

export function ChainCard({ chain, children }: ChainCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <ChainCardContext.Provider value={{ chain, isExpanded, toggle: () => setIsExpanded((v) => !v) }}>
      <div className="rounded-xl bg-app-elevated p-4">{children}</div>
    </ChainCardContext.Provider>
  );
}
```

```tsx
// Usage — composable, no prop drilling
import { ChainCard, ChainCardHeader, ChainCardBody, ChainCardVote } from "@/components/feed";

<ChainCard chain={chain}>
  <ChainCardHeader />
  <ChainCardBody />
  <ChainCardVote />
</ChainCard>
```

## Rules

1. **Every component is a folder.** `ComponentName/ComponentName.tsx` + `index.ts`. Never loose files. Nest subfolders when a subcomponent is complex enough to have its own children.
2. **Named exports only.** `export function Component` — never `export default`. Barrel from `index.ts`.
3. **One component per file.** PascalCase filenames matching the component name.
4. **Props as `type`, not `interface`.** Destructured, defined right above the component.
5. **`types.ts` for shared types.** When multiple files in a component folder need the same types.
6. **Context + hook for compound components.** `ComponentContext.tsx` exports both the context and `useComponent()`.
7. **Client components (`"use client"`) only when needed** — hooks, events, browser APIs.
8. **React Query hooks for server data.** Import from `@/hooks/`. No manual `useState`/`useEffect` fetch cycles.
9. **Context over prop drilling.** If 3+ subcomponents need the same data, create a context.
10. **Import layout shells from `src/layout/`.** Components here are content, not chrome.
11. **Icons from Lucide only.** `import { Icon } from "lucide-react"`. Never inline SVGs — not even for social/brand icons like Twitter, GitHub, or Bluesky. If Lucide doesn't have an exact brand icon, use the closest semantic equivalent (e.g. `Bird` for Bluesky). Inline `<svg>` is never acceptable.
12. **Reusable interactive bits belong in `primitives/`.** Components like `CopyButton`, `CodeBlock`, or any other self-contained interactive building block must live in `src/components/primitives/`, not be defined inline inside a domain component. If you catch yourself writing a generic interactive helper inside a domain component file, extract it immediately.
13. **Keep component files focused.** If a component file accumulates helper functions (parsers, formatters, label builders), extract them to `utils.ts`. If it accumulates subcomponents, split them into their own files. The main `Component.tsx` should be thin — imports, props, render.
