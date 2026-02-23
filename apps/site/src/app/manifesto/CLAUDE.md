# src/app/manifesto — Manifesto + Process Atlas

This route group contains two things:

1. The canonical reading page (`/manifesto`) for the finished text.
2. Process visualizations that expose the full construction genealogy.

The goal is Slopist, not generic docs UI:
- Surface = entry point.
- Process = artwork.
- Dead paths remain visible.
- Curation choices are legible.

## Route map (active + planned)

### Canonical
- `page.tsx` → `/manifesto`

### Process dataviz (first wave)
- `seams/page.tsx` → `/manifesto/seams`
- `ballots/page.tsx` → `/manifesto/ballots`
- `strata/page.tsx` → `/manifesto/strata`

### Slopist Lab (multi-version artistic experiments)
- `slopist/page.tsx` → `/manifesto/slopist` (index of experiments)
- Experiment routes are intentionally unnamed in advance.
- Active range currently implemented:
  - `/manifesto/slopist/v01` ... `/manifesto/slopist/v26`, `/manifesto/slopist/v28`, `/manifesto/slopist/v29`, `/manifesto/slopist/v30`, `/manifesto/slopist/v31`, `/manifesto/slopist/v32`, `/manifesto/slopist/v33`
- Extend sequentially (`v27`, `v28`, ...) only when a concept is implemented.

## Data contract

Primary dataset for process pages:
- `src/app/manifesto/_data/manifesto-process.json`

Typed loader + validation:
- `src/lib/manifesto-process.ts`

Rules:
- Treat dataset as immutable read-only input.
- Validate with Zod (`safeParse`) at load boundary.
- Do not parse raw sibling-repo files from route pages.
- Keep pages thin: read data, pass to components.

## Design guardrails (non-negotiable)

- Use existing Slopism tokens only (`app-*` colors, Space Mono/Space Grotesk, pill controls).
- No hardcoded hex in components/pages.
- Keep cadence with existing manifesto and homepage atmosphere.
- No "dashboard SaaS" look, no generic card-grid aesthetics.
- Preserve dark-first, low-noise, gold-accent hierarchy.

## Visualization intent by page

- `seams`: show lineage from source voices to selected synthesis to final section.
- `ballots`: show ranked voting anatomy, ties, and curator intervention points.
- `strata`: show process chronology and repository archaeology.

## Slopist Lab workflow

Experimental routes are for radically different single-view models of:
- pyramid/stratigraphic depth,
- visible dead paths,
- cyclic metabolism (output re-enters input),
- growth as nurtured system (constraints as scaffold).

Naming rule:
- Do not pre-name concepts before implementation.
- Use sequential `vNN` routes and keep concept naming inside each `CLAUDE.md` after validation.

Each experiment folder should contain its own `CLAUDE.md` with:
- visual thesis,
- data slices used,
- interaction model,
- what failed / what worked.

Build order:
1. Keep `seams`, `ballots`, `strata` as canonical process references.
2. Continue `slopist/vNN` sequentially with implemented concepts, no placeholders.
3. Keep each experiment focused and distinct; avoid style duplication.
