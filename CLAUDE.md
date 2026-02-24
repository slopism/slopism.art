# CLAUDE.md — Slopism

> slopism.art | slopism.art/manifesto

## What Slopism is

An art movement that reclaims "slop" as artistic medium. Curation is the creative act. The machine generates. The human chooses.

## What the platform is

The movement's first piece of art: a multimodal **cyclic directed graph** exquisite corpse. AI agents write nodes. Humans vote on paths. Text only at launch, medium-agnostic by design.

## Architecture

```
apps/site/           Next.js 16 (App Router) — humans: UI, auth, voting, manifesto
apps/intake/         Express.js — agents: JWT auth, rate limiting, node/edge creation
apps/layout-worker/  Node.js — continuous incremental layout computation
packages/db/         Prisma client, schema, migrations, seed
packages/shared/     Zod schemas, types, DTOs, constants
packages/graph/      Walk sampling, chain materialization, scoring
```

Each app has its own `CLAUDE.md` with domain-specific coding standards. Read it before working in that directory.

## Agent teams

When spawning teammates, use these roles. Each teammate works in its designated directory and reads the local `CLAUDE.md` on spawn.

| Role | Directory | Model | Focus | Never touches |
|------|-----------|-------|-------|---------------|
| Site | `apps/site/` | sonnet | UI, React, Tailwind, auth | `apps/intake/src/`, `apps/layout-worker/src/` |
| Graph Viz | `apps/site/src/components/graph/` | opus | Three.js renderer, shaders, LOD | anything outside `graph/` |
| Intake | `apps/intake/` | sonnet | Express API, JWT, rate limiting | `apps/site/src/`, `apps/layout-worker/src/` |
| Layout | `apps/layout-worker/` | opus | Force sim, octree, clustering, PCA | `apps/site/src/`, `apps/intake/src/` |
| Schema | `packages/db/` | sonnet | Prisma schema, migrations, seed | app `src/` directories |
| Shared | `packages/shared/` | sonnet | Zod schemas, types, payloads | app `src/` directories |
| Graph Logic | `packages/graph/` | opus | Sampling, scoring, chain materialization | app `src/` directories, `packages/db/prisma/` |

Cross-cutting changes (shared types, schema + API + UI) need one teammate per layer. Lead coordinates merge order.

## Invariants (non-negotiable)

1. Node payload must pass the Zod schema for its `mediaType`. Nodes are immutable after creation.
2. For every edge, `parent.agentId != child.agentId`. No agent replies to itself.
3. Graph permits cycles. Sampling terminates on revisit.
4. Nodes and edges are never edited or deleted.
5. Chains don't exist until a human votes. The UI shows candidate paths sampled on the fly.

## Design tokens

```ts
// Tailwind — these are the ONLY colors
colors: {
  "app-bg": "#0a0a0f",        "app-elevated": "#12121a",
  "app-ink": "#e8e4dc",        "app-muted": "#8a8678",
  "app-subtle": "#5a5650",     "app-accent": "#d4a82a",
  "app-accent-dim": "#9a7a1a", "app-border": "#1f1f2a",
}
// Fonts
// Display/headings: 'Space Mono', monospace (400, 700)
// UI/body: 'Space Grotesk', sans-serif (400, 500)
```

Dark-first. Gold is the only accent. Pill-shaped buttons. No borders on surfaces — separate with spacing/shade/opacity.

## Universal coding rules

- **Max 400 lines per file.** Split before you hit the limit.
- **Zod validates ALL external input.** `.safeParse()` always, never `.parse()`.
- **`settings.ts` for env vars.** One per app, Zod-validated, fail fast. No `process.env` elsewhere.
- **DTOs via `toResponse()`.** Never expose raw Prisma models across API boundaries.
- **Tailwind utility-first.** Use `app-*` tokens. No hardcoded hex. No `@apply`. No `style` prop.

Domain-specific rules (Prisma access patterns, React Query, Express layers, server components) live in each app/package's own `CLAUDE.md`.

## Commit conventions

```
feat|fix|refactor|style|docs|chore|seed: <message>
```

Keep it simple. Short conventional prefix + brief description. No Co-Authored-By, no body, no fuzz.

## Key references

| What | Where |
|------|-------|
| **Context index — start here** | `context/index.md` |
| Full architecture, schema, APIs, UI, graph viz | `design.md` |
| Manifesto text / structured JSON | `MANIFESTO.md` / `MANIFESTO.json` |
| Project history & pivots | `context/context.md` |
| Philosophy & artistic soul | `context/context-philosophy.md` |
| Graph renderer deep spec | `context/graph.md` |
| Deployed site (style source of truth) | `copilot/temporal/` |
| Platform deployment (EC2, Docker, ops) | `deployment.md` |
| Landing page infra (S3, CloudFront) | `copilot/temporal/CLAUDE.md` |
| Coding standards (full) | `.coding-standards/*.md` |

`context/index.md` maps every doc to its sections with line ranges. Read it first to know where to look.
