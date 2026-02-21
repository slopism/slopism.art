# src/octree/ — Spatial LOD + Root Topology Payload

Pure math modules for octree construction and root-level topology aggregation.

## Scope

- `build.ts`, `update.ts`, `summarize.ts`: octree geometry + summary propagation.
- `boundary.ts`: boundary/interior classification for additive LOD positions.
- `topology.ts`: root topology payload used by site contour shell/debug.

No DB access in this folder.

## Topology Contract (`topology.ts`)

`buildRootTopology(bounds, nodes, edges)` outputs:

- `data.topology.bundles`: weighted curved links between selected spatial areas.
- `data.topology.scaffoldPoints`: sampled points for contour field support.
- `data.areas`: selected area centroids + density metadata.

This is a **compressed structural layer**, not a full edge dump.

## Connectivity Rules

The root topology payload must remain connected even when heavy filtering is applied.

Current strategy:

1. Build candidate bundle accums from real graph edges (area-to-area).
2. Select strongest bundles under budget.
3. Run `ensureConnectedByRealBundles(...)`:
   - if selected set disconnects, backfill with real cross-component candidates.
4. Run `stitchDisconnectedComponents(...)`:
   - if components still remain, add synthetic stitch bridges.

Result target:

- all selected `areas` appear in a single topology component in payload.
- bridges are weighted strongly enough to survive renderer/field thresholding.

## Smoothing Rules

Bundle harshness is controlled by curved midpoint displacement.

`getRaisedMidpoint(...)` must:

- keep global strand readability,
- avoid excessive arches that look noisy,
- keep long-distance links smooth and cohesive.

Current constants in `topology.ts`:

- `MIDPOINT_OFFSET_BASE`
- `MIDPOINT_OFFSET_WEIGHT`
- `MIDPOINT_OFFSET_MAX_RATIO`

If contour looks too jagged, adjust these before touching frontend shell parameters.

## Weight Stability Rules

Low-weight but connectivity-critical bundles must not vanish.

Current protections:

- `STITCH_WEIGHT_FACTOR` boosts synthetic stitch bridges.
- `BACKFILL_WEIGHT_FLOOR_RATIO` raises minimum weight for real backfilled connectors.

Do not drop these without validating payload connectivity and shell continuity.

## Validation Workflow (Required After Topology Changes)

From repo root:

```bash
set -a; source .env; set +a
(cd apps/layout-worker && npx tsx src/rebuild-octree.ts)
(cd apps/layout-worker && npx tsx src/probe-graph-connectivity.ts)
curl -s 'http://localhost:3000/api/v1/graph/tree?layers=topology,areas'
```

Checks:

1. graph connectivity probe: `componentCount=1` (raw graph).
2. root topology payload: `areas` + `bundles` should form one component.
3. frontend contour layer toggle should visibly keep branch bridges present.

## Practical Notes

- Raw graph being connected does NOT guarantee selected/budgeted topology payload is connected.
- If payload is connected but shell looks disconnected, issue is usually seed downsampling or MC threshold in site layer.
- Fix generator-side connectivity first; fix shell-side visibility second.
