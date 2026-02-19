# Continue From Here — Wireframe Visual Tuning

## What we're doing

Iterating on the **ImpostorLayer** wireframe to match the reference image at `context/graph-references/zoom-out-ex-1.jpg`. The reference shows a dark, thick, textured mass with fibrous internal structure and tiny bright dots on the boundaries.

## What we already did (this session)

### Completed tasks
1. **Fixed dim→bright flash** — ImpostorLayer skips <200 positions, atomic mesh swap, fade-in animation (~600ms)
2. **Disabled CloudLayer** — removed from GraphRenderer entirely (was dead weight on octree path)
3. **Increased octree sample budget** — `SAMPLE_BUDGET: 200 → 1000` in both `rebuild-octree.ts` and `index.ts`. Rebuilt octree. Root: 98→277, L1: 397→1106, L2: 2041→5103
4. **Disabled edge fetching** — was causing infinite refetch loop during auto-rotation. Commented out in GraphPanel.tsx with TODO
5. **Added per-vertex colors** — `buildNoisyCurves()` now returns both position and color buffers. Each fan line gets random brightness variation (±70%) creating internal texture

### Current ImpostorLayer params (file: `apps/site/src/components/graph/layers/ImpostorLayer.ts`)
```
IMPOSTOR_ALPHA = 0.16
K_NEIGHBORS = 14
SUBDIVISIONS = 10
FAN_COUNT = 14
NOISE_AMP = 0.25
BASE_R = 0x0c / 255  (~0.047)
BASE_G = 0x14 / 255  (~0.078)
BASE_B = 0x1c / 255  (~0.110)
COLOR_VARIATION = 0.7
MIN_POSITIONS = 200
```

### Current NodeLayer params (file: `apps/site/src/components/graph/layers/NodeLayer.ts`)
```
BASE_NODE_SIZE = 0.4
NODE_OPACITY = 0.7
```
Currently receives ALL positions (not just boundary). User wants to tune dots after wireframe is settled.

## What we're iterating on RIGHT NOW

**Wireframe color and density** — comparing against the reference image each iteration:

| Screenshot | Params | Result |
|-----------|--------|--------|
| 043 | COLOR=0x1a2535, ALPHA=0.14, FAN=8, K=12 | Too transparent, not solid enough |
| 044 | COLOR=0x1e2d3d, ALPHA=0.22, FAN=8, K=14 | More solid but too blue |
| 045 | COLOR=0x162028, ALPHA=0.18, FAN=8, K=14 | Better tone but still too transparent |
| 046 | COLOR=0x182530, ALPHA=0.28, FAN=14, K=14, SUB=10 | Solid mass but flat/single-color |
| 047 | Vertex colors: BASE=0x182838, VAR=45% | Texture visible but WAY too bright |
| 048 | BASE=0x0e1822, VAR=35% | Still too bright |
| 049 | BASE=0x101c28, VAR=70%, ALPHA=0.28 | Good texture but too bright overall |
| 050 | Same but ALPHA=0.16 | Fibrous texture visible, still too blue |
| 051 | BASE=0x0c141c, ALPHA=0.16 | Pending screenshot |

### Key insights from reference analysis
- Mass is DARK charcoal-blue, barely above background (`0x0a0a0f`)
- NOT teal — more neutral gray with subtle blue
- Interior is nearly opaque
- Texture comes from fan convergence patterns (dark centers where lines meet)
- Wide variation: some lines nearly invisible (dark), some visible (lighter)
- Dots are TINY, cyan-white, boundary-only, thousands of them

## What's next (in order)

1. **Finish wireframe tuning** — get the color/density right vs reference
2. **Tune dots** — switch back to boundary-only, make much smaller (~0.2), brighter cyan-white color
3. **Commit the visual tuning batch**
4. **Add real edge layer at street zoom** (task #4 from original plan)

## Key files

| File | What |
|------|------|
| `apps/site/src/components/graph/layers/ImpostorLayer.ts` | Wireframe impostor — tuning params at top |
| `apps/site/src/components/graph/layers/NodeLayer.ts` | Dot layer — params at top |
| `apps/site/src/components/graph/GraphRenderer.ts` | Routes positions to layers |
| `apps/site/src/components/graph/GraphPanel/GraphPanel.tsx` | Orchestration, edge fetch disabled |
| `apps/layout-worker/src/rebuild-octree.ts` | Octree rebuild script (SAMPLE_BUDGET=1000) |
| `apps/layout-worker/src/index.ts` | Worker entry (OCTREE_SAMPLE_BUDGET=1000) |
| `context/graph-references/zoom-out-ex-1.jpg` | THE reference image we're matching |
| `context/graph-screenshots/` | All iteration screenshots (016-051+) |
| `context/pipeline.md` | Full pipeline explanation |

## How to iterate

1. Edit params in ImpostorLayer.ts (constants at top of file)
2. Next.js hot-reloads automatically
3. Screenshot: `npx playwright screenshot --channel chrome --viewport-size='1400,900' --wait-for-timeout=5000 'http://localhost:3000/le-vin-nouveau' context/graph-screenshots/NNN-description.png`
4. Compare to reference at `context/graph-references/zoom-out-ex-1.jpg`
5. Repeat

## Commits made this session

- `042f548` — fix: smooth fade-in for impostor wireframe — no abrupt pop or dim flash
- (pending) — refactor: remove CloudLayer, increase octree budget, vertex colors, edge fetch disable
