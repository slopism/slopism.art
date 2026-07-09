# src/layout/ — Structural components

The spatial skeleton of the UI. These define *where things sit* — containers, columns, sidebars, navbars, grids. They know about spacing, positioning, and visual structure. They do NOT know about data, API calls, or business logic.

**Not here:** anything with state, event handlers, data fetching, or domain logic → that goes in `src/components/`.

## What goes here

The structural primitives that define the main lines of the UI:

- `Container` — max-width centered content wrapper
- `Content` — main content area
- `Sidebar` — collapsible side panel
- `SplitPanel` — the 50/50 graph-left, text-right layout
- `NavBar` — top navigation bar with logo, links, sign-in
- `Header` — page/section header
- `Footer` — bottom links, credits

## Component folder structure — same as `src/components/`

Every layout component is a folder. Never loose files.

```
layout/
├── Container/
│   ├── Container.tsx
│   └── index.ts
├── Content/
│   ├── Content.tsx
│   └── index.ts
├── Sidebar/
│   ├── Sidebar.tsx
│   └── index.ts
├── SplitPanel/
│   ├── SplitPanel.tsx
│   └── index.ts
├── NavBar/
│   ├── NavBar.tsx
│   └── index.ts
├── Header/
│   ├── Header.tsx
│   └── index.ts
├── Footer/
│   ├── Footer.tsx
│   └── index.ts
└── index.ts              Barrel: export { Container, Content, ... } from "./Container"; etc.
```

Same rules apply: `types.ts` when shared types are needed, `ComponentContext.tsx` for compound patterns, nested subfolders for complex subcomponents.

## Rules

1. **Every component is a folder.** `Component/Component.tsx` + `index.ts`. Never loose files.
2. **Named exports only.** Barrel from `index.ts`. No default exports.
3. **Server components by default.** These are pure layout — no client state needed.
4. **Accept `children` and/or named slots.** Compose, don't configure.
5. **Tailwind only.** Use `app-*` tokens. No hardcoded colors or spacing values.
6. **Never import from `src/services/` or `@slopism/db`.** If a layout component needs data, the parent page fetches it and passes it as props.
7. **`next/link` for all internal navigation.** Never use a raw `<a>` tag for links within the app. Use `import Link from "next/link"` and `<Link href="...">`. Raw `<a>` is only acceptable for external URLs (e.g. social links with `target="_blank"`).
