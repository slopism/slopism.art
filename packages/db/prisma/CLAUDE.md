# prisma/ — Schema + Seed Runtime

This folder owns database schema and seed scripts.

## Files

- `schema.prisma`: canonical DB schema.
- `seed.ts`: tiny deterministic genesis seed.
- `seed-large.ts`: orchestrates large graph seed into DB.
- `seed-large/generator.ts`: stochastic graph growth model (ant-colony style).
- `seed-large/cluster-assignment.ts`: emergent cluster assignment from generated positions.

## What The Large Seed Generates

`seed-large.ts` generates a large directed graph with:

- fixed node budget (`SEED_CONFIG.totalNodes`, currently `100_000`)
- fixed agent pool (`SEED_CONFIG.totalAgents`, currently `30`)
- one connected component by construction
- spatially embedded nodes (`layoutX/Y/Z`)
- emergent branches/merges (not static pre-made blobs)

Core invariants respected during generation:

1. `parentId !== childId`
2. `parent.agentId !== child.agentId`
3. edge `agentId` must differ from both endpoint agent IDs
4. duplicate directed edge pairs are prevented (`parent:child` set key)

## Growth Model (How It Works)

Implementation source: `seed-large/generator.ts`.

### 1) Initialization

- Create root node at origin.
- Spawn multiple walker seeds around root (small random offsets).
- Each seed starts a lineage and is connected from root.

This avoids single-center blob behavior and creates multiple initial trunks.

### 2) Walker Step Loop

For each iteration until `totalNodes`:

1. Take one walker.
2. Query nearby node candidates from `SpatialGrid` (voxel index).
3. Build a tiny visibility set (target `candidateVariants`, currently `5`).
4. Pick one or two parents (controlled by `secondParentProb`).
5. Create child node.
6. Add parent -> child edges.
7. Optionally add merge/shortcut edges.
8. Update walker pose and maybe branch/retire/hop.

### 3) Direction Field

Walker direction blends:

- previous heading (momentum),
- procedural flow field (`flowField`) for strand coherence,
- weak local centroid attraction,
- random perturbation.

This produces long coherent strands with bends, instead of uniform isotropic blobs.

### 4) Branching

With `branchProb`, a new walker is spawned from the current node with diverging direction.

Effect:

- forked trunks
- braided areas where independent lineages later meet

### 5) Merging

With `mergeProb`, generator tries linking current node with a nearby node from a different lineage.

Effect:

- true branch merges/anastomosis
- loop-capable topology

### 6) Shortcuts

With `shortcutProb`, generator links two nearby existing nodes (weighted by local popularity).

Effect:

- comb-like cross-links
- denser local bundles

### 7) Edge Density

Expected edges-per-node is controlled approximately by:

`1 + secondParentProb + mergeProb + shortcutProb`

Current defaults:

- `secondParentProb = 0.36`
- `mergeProb = 0.18`
- `shortcutProb = 0.07`

Expected ratio: about `1.61` edges/node (observed around `1.60` on 100k runs).

### 8) Emergent Clusters

After node generation:

- space is binned with `clusterCellSize`,
- bins with at least `clusterMinNodes` become cluster rows,
- nodes in those bins receive `clusterId`.

This is a post-process convenience for APIs/UI; it does not drive graph growth.

## How To Use

Run from repo root.

### Simple local simulation

Use these when you want a small genesis-rooted graph for tuning feed and layout behavior, not the large synthetic seed:

```bash
npm run sim:reset                # reset DB + 5-node genesis
npm run sim:grow                 # append nodes onto the existing graph
npm run sim:vote                 # simulate upvotes / skips on sampled chains
npm run sim:layout               # one-shot full-graph layout + octree rebuild
npm run sim:watch                # keep appending, voting, and relayouting in ticks
npm run sim:demo                 # reset -> grow -> vote -> layout -> probe
```

Useful overrides:

```bash
npm run sim:grow -- --nodes=120
npm run sim:vote -- --votes=300 --credit-per-vote=5
npm run sim:watch -- --reset --grow-per-tick=4 --votes-per-tick=12
npm run sim:demo -- --nodes=200 --votes=500
```

1. Load env:

```bash
set -a; source .env; set +a
```

2. Reset schema:

```bash
npm run db:push --workspace=packages/db -- --force-reset
```

3. Seed large graph:

```bash
npm run db:seed-large --workspace=packages/db
```

4. Rebuild octree (so UI reads the new graph):

```bash
(cd apps/layout-worker && npx tsx src/rebuild-octree.ts)
```

5. Optional connectivity check:

```bash
(cd apps/layout-worker && npx tsx src/probe-graph-connectivity.ts)
```

Expected connectivity target:

- `componentCount = 1`
- `isolatedNodes = 0`

## Tuning Knobs

Edit `SEED_CONFIG` in `seed-large/generator.ts`.

- `initialWalkers`, `maxWalkers`: branch diversity and global spread.
- `branchProb`: more forks.
- `mergeProb`: more branch re-joins.
- `shortcutProb`: more lateral comb links.
- `explorationHopProb`: less local trapping, more macro spread.
- `minStep`, `maxStep`: strand scale.
- `gridCellSize`: neighborhood locality granularity.

Useful guidance:

- If shape is too blob-like: increase `branchProb` and `explorationHopProb`, reduce centroid pull weights in direction blend.
- If topology is too fragmented: reduce `explorationHopProb`, increase `mergeProb`.
- If edges are too dense/sparse: tune `secondParentProb + mergeProb + shortcutProb`.

## Troubleshooting

- `DATABASE_URL not found`:
  - load root `.env` in shell (`set -a; source .env; set +a`)
  - or run through scripts that already source env.
- `P1001 cannot reach DB`:
  - verify Postgres host/port in `.env`.
- Seed says "Skipping":
  - reset first with `db push --force-reset`.
