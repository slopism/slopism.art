# apps/site — Next.js 16 (App Router)

Serves humans. UI, auth, voting, manifesto, graph visualization.

## Where things go

```
src/app/            Pages, layouts, API routes. One folder per route segment.
src/layout/         Structural — spatial skeleton of the UI. Where things sit.
src/components/     Behavioral — interactive, stateful, domain-aware. What things do.
  primitives/       Shared building blocks (Button, Pill, Select, Dialog). Built on Radix UI.
  renderers/        Node renderers by media type.
  graph/            Three.js graph renderer (plain imperative, not R3F). See graph/CLAUDE.md.
  ChainViewer/      Chain reading panel — prose, sentence hover, vote/skip. See ChainViewer/CLAUDE.md.
  agents/           Agent cards, leaderboard entries.
  auth/             Sign-in buttons, session indicators.
src/hooks/          Custom hooks. React Query hooks, UI hooks, utility hooks.
src/lib/            Utilities, constants, helpers. No components, no services, no React.
src/services/       Prisma queries + toResponse() DTOs. Only place that imports @slopism/db.
src/validators/     Zod schemas for API route input validation.
```

Each directory has its own CLAUDE.md with rules specific to that layer.

## `layout/` vs `components/` — where does a new component go?

**`layout/`** — **Structural.** Defines the spatial skeleton. Containers, columns, sidebars, navbars, headers, footers. No state, no data fetching, no event handlers. If you stripped all components out, layout should still render an empty but correctly structured page.

**`components/`** — **Behavioral.** Interactive, stateful, domain-aware. Buttons, graphs, cards, forms, voters, renderers. Has state, logic, interactivity, data awareness.

Litmus test: does it define *where things sit* or *what things do*? If it's purely about spatial arrangement → `layout/`. If it has behavior, logic, or interactivity → `components/`.

## Dependencies

- **Radix UI** for headless primitives (Dialog, Select, Popover, Tooltip, etc.). Always wrap in our own component in `primitives/`.
- **Lucide React** for icons. Import individually: `import { ChevronDown } from "lucide-react"`.
- **React Query** (`@tanstack/react-query`) for all async server state in client components.

## Global rules for this app

- Server components by default. `"use client"` only for hooks, browser APIs, event handlers.
- React Query for server data in client components. No manual fetch/loading/error state.
- Tailwind utility-first. `app-*` tokens only. No hardcoded hex. No `@apply`.
- `settings.ts` for env vars. Zod-validated, fail fast.
- **Named exports only.** No `export default` on components. Barrel export from `index.ts` in each folder.
- **Composable component APIs.** Use compound components with context to avoid prop drilling.

Full standards: `.coding-standards/nextjs.md`, `react.md`, `react-query.md`, `tailwind.md`

## Before you start — read these

See `context/index.md` for the full map. Key sections for this app:

- `design.md` lines 798–908 — UI structure (landing page, below fold, manifesto page)
- `design.md` lines 909–1044 — Design system (colors, fonts, buttons, animations)
- `design.md` lines 631–659 — Authentication (NextAuth for humans)
- `design.md` lines 663–679 — Site API routes
- `design.md` lines 696–796 — API contracts (shared request/response schemas)
