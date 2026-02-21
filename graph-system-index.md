# Graph System Index (Current Implementation)

## Index
1. System At A Glance
2. Data Origins In The Database
3. Worker Pipeline: From Dirty Nodes To Octree Rows
4. Octree Cell Payload Semantics (What `data.positions` Really Is)
5. Site API Layer (How UI Retrieves Octree + Chain + Labels)
6. UI Graph Pipeline (React + Caches + Traversal + Sampling)
7. Renderer Pipeline (Three.js Core + Layer Responsibilities)
8. Layer Visibility And Toggle Mechanics
9. Telemetry, View Tokens, And Reproducible Views
10. Why The Visual Topology Changes While Zooming (Current Behavior)
11. Gaps Between Desired Behavior And Current Architecture
12. Practical Mental Model For Iterating Safely
13. Octree 101 (Beginner Explanation)
14. Deep-Dive Reference

## 1. System At A Glance

There are two separate but connected pipelines:

- Spatial pipeline (octree): `Node.layoutX/Y/Z` -> layout-worker -> `OctreeNode` rows -> `/api/v1/graph/tree` -> client traversal -> sampled points -> nebula/detail/contour rendering.
- Curation pipeline (chain): `Node` + `Edge` graph sampling -> chain candidate -> chain node positions -> chain layer + node labels + node telemetry.

These pipelines meet inside `GraphPanel` + `GraphRenderer`.

## 2. Data Origins In The Database

Primary source fields:

- Node positions: `packages/db/prisma/schema.prisma` (`Node.layoutX`, `Node.layoutY`, `Node.layoutZ`)
- Cluster assignment: `Node.clusterId` + `Cluster` table
- Octree storage: `OctreeNode` table with bounds, centroid, spread, `nodeCount`, and `data` JSON

Important octree payload detail:

- `OctreeNode.data` currently stores:
  - `isLeaf: boolean`
  - `positions: Array<{ id, x, y, z, isBoundary }>`
- No edge geometry is stored in octree payload today.

## 3. Worker Pipeline: From Dirty Nodes To Octree Rows

Main entry:
- `apps/layout-worker/src/index.ts`
What is a dirty node:
- A node is "dirty" when `Node.layoutDirtyAt` is non-null.
- Dirty means "its spatial position may no longer be valid and must be recomputed."
Where nodes become dirty:
- New node creation marks itself dirty (`apps/intake/src/services/node.service.ts`).
- New edge marks parent + child dirty (`apps/intake/src/services/edge.service.ts`).
- Vote flow marks chain nodes dirty after credit updates (`apps/site/src/services/chain.service.ts`).
Lifecycle fields:
- `layoutDirtyAt != null`: queued for layout update.
- `writePositions(...)`: writes `layoutX/Y/Z`, sets `layoutUpdatedAt`, clears `layoutDirtyAt`.
- `fetchSettledNodes(since)`: uses `layoutUpdatedAt` to pick recently settled nodes for clustering/octree pass.
Flow:
1. Dirty layout pass
   - Pull up to 50 dirty nodes (`fetchDirtyNodes(50)`).
   - For each dirty node, load 2-hop neighborhood graph.
   - Run force simulation (`SIMULATION_ITERATIONS` default 100).
   - Persist updated positions and clear dirty flags.
2. Cluster pass (recently settled only)
   - Pull up to 5000 settled nodes since last octree pass.
   - DBSCAN in 3D + descriptor computation.
   - Persist `Cluster` and write `Node.clusterId`.
3. Octree rebuild pass (global)
   - Pull all positioned nodes (`fetchAllPositionedNodes()`).
   - Build octree + propagate summaries.
   - Persist octree rows (`deleteMany` + `createMany` full rewrite).
Performance profile (estimated ranges, not benchmark measurements):
- Dirty-node fetch + flag checks: lightweight, usually milliseconds to low tens of ms.
- Neighborhood fetch + simulation loop: medium to heavy; scales with dirty batch and neighborhood size.
- Settled-node DBSCAN (<=5000): medium; bounded by 5k cap, usually sub-second class.
- Global positioned-node fetch: heavy when total positioned nodes is large.
- Global octree rebuild + DB write: heavy; dominant cost at scale.
Reference total positioned-node scenarios for the global octree pass:
- ~10k nodes: typically sub-second to low-seconds class.
- ~100k nodes: typically seconds class.
- ~1M nodes: typically multi-second to tens-of-seconds class, depending heavily on DB throughput and host CPU.
Current constants in worker:
- `maxPerLeaf = 200`
- `sampleBudget = 1000`
ID mapping:
- internal logical IDs: `root`, `root-3`, `root-3-7`
- DB IDs: `octree_root`, `octree_root-3`, `octree_root-3-7`

## 4. Octree Cell Payload Semantics (What `data.positions` Really Is)

Builder:

- `apps/layout-worker/src/octree/build.ts`

Rules:

- Adaptive octree subdivision by count threshold (`maxPerLeaf`)
- Additive LOD ownership:
  - Internal cell keeps sampled subset (`gridSample`)
  - Remaining points go to children
  - Leaf keeps all remaining points
- `nodeCount` tracks total subtree size, not only `positions.length`

Boundary flag:

- `detectBoundary(...)` in `apps/layout-worker/src/octree/boundary.ts`
- Boundary is local, cell-relative density logic:
  - Neighbor counting in hash grid
  - Bottom 25% by neighbor count marked `isBoundary = true`
- This is not a global graph-surface computation.

Summary propagation:

- `apps/layout-worker/src/octree/summarize.ts`
- Internal centroid/spread/nodeCount recomputed bottom-up from children + own sampled positions.

## 5. Site API Layer (How UI Retrieves Octree + Chain + Labels)

Octree endpoints:

- Root: `apps/site/src/app/api/v1/graph/tree/route.ts`
  - Uses `getRoot()` from `apps/site/src/services/octree.service.ts`
- Cell by ID: `apps/site/src/app/api/v1/graph/tree/[id]/route.ts`
  - Uses `getNode(id)`

Data shape:

- `OctreeNodeResponse` in `apps/site/src/services/octree.service.ts`
- `childIds` are resolved from DB relation (`children`)
- `data` is passed through as `unknown` (shared schema also uses `z.unknown()`)

Chain endpoints used by graph panel:

- Candidate sampling: `/api/v1/graph/sample` -> `sampleChain(...)`
- Chain overlay positions: `/api/v1/graph/chain-overlay` -> `getChainOverlayFromNodeIds(...)`
  - Reads `Node.layoutX/Y/Z` for selected chain node IDs

Node label endpoint:

- `/api/v1/graph/nodes/labels`
  - Returns text snippet + node position for selected node IDs

## 6. UI Graph Pipeline (React + Caches + Traversal + Sampling)

Main wrapper:

- `apps/site/src/components/graph/GraphPanel/GraphPanel.tsx`

Data ingress:

- Octree root/child fetcher: `useGraphData()`
- Chain candidate: `useSampleChain("random")`
- Chain overlay points: `useChainOverlay(nodeIds)`
- Label snippets: `usePointLabels(focusIds)`

Client cell cache model:

- In-memory map `cellCacheRef: Map<string, OctreeCell>`
- Pinned cells: root + root children (anchors)
- Visible cells refreshed by traversal loop
- Cache pruned with LRU-like `seenAt` policy

Traversal:

- `OctreeTraversal` (`apps/site/src/components/graph/systems/OctreeTraversal.ts`)
- Inputs:
  - camera position
  - frustum test callback
  - orbit pivot target
- Refinement gates:
  - frustum inclusion
  - hemisphere bias relative to camera approach direction
  - screen-space error threshold
- Output:
  - `renderCells`
  - `fetchIds` (children to request)

Render sampling budget in `GraphPanel/config.ts`:

- `MAX_RENDER_POSITIONS = 3200`
- `MAX_ANCHOR_POSITIONS = 1500`
- `MAX_DYNAMIC_POSITIONS = 1700`
- `MAX_CONTOUR_POSITIONS = 2400`
- `MAX_VISIBLE_CELLS = 140`
- `MAX_CACHE_CELLS = 420`

Sampling function:

- `sampleCoverageByCells(...)` in `apps/site/src/components/graph/utils/positionSampling.ts`
- Per-cell weighted allocation (sqrt of `nodeCount`) + stable hash selection by `(cellId, pointId)`

Important behavior:

- UI never pushes all cached points directly.
- UI first re-samples to capped budgets, then sends to renderer.

## 7. Renderer Pipeline (Three.js Core + Layer Responsibilities)

Core class:

- `apps/site/src/components/graph/GraphRenderer.ts`

GraphRenderer owns:

- WebGL renderer + scene + camera controller + postprocessing
- Layer instances:
  - `NebulaLayer`
  - `ChainLayer`
  - `DetailLayer`
  - `PointLabelLayer`
  - `ChainTelemetryLayer`
  - `TopologyShellLayer`

Layer roles:

- NebulaLayer (`layers/NebulaLayer/NebulaLayer.ts`)
  - Converts sampled points into jittered density points (`DENSITY_JITTER_COUNT = 6`)
  - Renders offscreen density target + blur + composite shader pass
  - Applies near-camera fade in shader using camera position

- ChainLayer (`layers/ChainLayer/ChainLayer.ts`)
  - Renders chain nodes + connecting line from chain overlay positions

- DetailLayer (`layers/DetailLayer/DetailLayer.ts`)
  - Dynamic near-camera detail points
  - Hard cap `MAX_DETAIL_POINTS = 20_000`
  - Throttled refresh (`150ms`)

- PointLabelLayer (`layers/PointLabelLayer/PointLabelLayer.ts`)
  - Small sprite labels near selected focus nodes
  - Styles differ by label kind (`node` vs `cluster`)

- ChainTelemetryLayer (`layers/ChainTelemetryLayer/ChainTelemetryLayer.ts`)
  - Debug sprites around visible chain nodes with distance and camera-relative coordinates

- TopologyShellLayer (`layers/TopologyShellLayer/TopologyShellLayer.ts`)
  - Debug hull layer based on sampled positions only
  - Uses convex hull geometry over global sample + k-means cluster subsets
  - Not edge-aware and not a true global graph manifold solver

## 8. Layer Visibility And Toggle Mechanics

Source of truth:

- `GraphPanel` state `layerVisibility` (`GraphLayerVisibility`)
- Passed into `GraphRenderer.setLayerVisibility(...)`

Toggle mapping in renderer:

- `nebula` -> `NebulaLayer.setBaseVisible(...)`
- `chain` -> `ChainLayer.setVisible(...)`
- `detail` -> `DetailLayer.setEnabled(...)`
- `labels` -> label layer visibility gate (also requires close zoom condition)
- `nodeTelemetry` -> `ChainTelemetryLayer.setVisible(...)`
- `contour` -> `TopologyShellLayer.setVisible(...)`

Extra label gate:

- Labels only show when:
  - `labels` toggle is true
  - and detail opacity threshold is high enough (`detailOpacity > 0.74`)

Key point:

- Layer toggles affect visibility/rendering, not octree fetching.

## 9. Telemetry, View Tokens, And Reproducible Views

Dock:

- `apps/site/src/components/graph/GraphPanel/GraphTelemetryDock.tsx`

Collected telemetry includes:

- Camera position
- Orbit target
- Distance / zoom / FOV
- Azimuth + polar
- Auto-rotate state
- Visible chain-node relative metrics

View token:

- `encodeGraphViewToken(...)` in `apps/site/src/components/graph/utils/viewToken.ts`
- Encodes snapshot -> JSON -> base64url -> `gv1_...`
- Supports:
  - camera
  - target
  - fov
  - autoRotate
  - layerVisibility
  - chainId

Apply token path:

- `window.__graphDebug.applyViewToken(token)` in `GraphPanel`
- Decodes and applies via `GraphRenderer.applyViewSnapshot(...)`

## 10. Why The Visual Topology Changes While Zooming (Current Behavior)

Today, topology shifts happen because multiple data selections can change with camera motion:

- Traversal chooses different `renderCells` as SSE/frustum/hemisphere tests change.
- New child cells are fetched and inserted; old cells may be pruned from cache.
- `GraphPanel` re-samples positions from currently visible/pinned/cached cells under strict caps.
- Contour input currently comes from cached-cell sampled points and is rebuilt when cache size changes.

So even if camera motion is smooth, input samples can be discontinuous by design.

## 11. Gaps Between Desired Behavior And Current Architecture

If the target is a stable global blanket/envelope that stays coherent while zooming:

- Current octree payload does not include edge bundle geometry.
- `isBoundary` is per-cell density boundary, not global graph envelope boundary.
- Topology shell currently derives from sampled points only, with convex hull heuristics.
- Contour recomputation is tied to cache evolution, so it is expected to morph as LOD/cache changes.

This is why the current contour is useful as a debug approximation, but not yet a stable graph-wide shell.

## 12. Practical Mental Model For Iterating Safely

Use this separation when tuning:

- Retrieval/LOD correctness:
  - `layout-worker` octree build + site octree routes + `OctreeTraversal`
- Perceptual continuity:
  - `GraphPanel` sampling budgets + cache retention strategy + contour update policy
- Visual aesthetics/perf:
  - layer shaders/materials (nebula/detail/chain/labels)

When behavior looks wrong, identify which layer of the stack is causing it first:

1. Data changed?
2. Selection changed?
3. Sampling changed?
4. Rendering changed?

That ordering avoids mixing retrieval bugs with shader/appearance tuning.

## 13. Octree 101 (Beginner Explanation)

Think of octree as 3D map tiling:
- one big box (`root`) contains all points
- if too dense, split into 8 sub-boxes (octants)
- recursively split dense sub-boxes
- stop when each terminal box is small enough

Addressing model (why `octree_root-2-7`, not `octree/i/j/k`):
- IDs are tree paths, not fixed-grid coordinates
- `octree_root-2-7` means: root -> child 2 -> child 7
- `octree_root-2-7-3` means one level deeper (finer cell)
- each extra index is one more octree depth step (about 1/8 parent volume)
- this octree is adaptive+sparse, so path IDs map directly to existing DB rows

How UI knows what to call:
- it fetches root first (`/api/v1/graph/tree`)
- every node returns explicit `childIds`
- UI never computes `(i,j,k)`; it follows those `childIds`
- if child data is needed and missing, UI requests `/api/v1/graph/tree/:id` for those IDs

How UI decides which section is required:
- traversal runs camera-based LOD on loaded cells
- gates: frustum check, hemisphere bias, SSE threshold
- SSE used is `sse = (geometricError / distanceToCamera) * screenFactor`
- if SSE is low enough, render this cell
- if SSE is high and children exist, refine (recurse if loaded, fetch if missing)

What each octree node stores:
- box bounds (`boundMin*`, `boundMax*`) + summaries (`centroid`, `spread`, `nodeCount`, `geometricError`)
- payload `data = { isLeaf, positions }`
- current `positions` are sampled point records `{ id, x, y, z, isBoundary }`
- there is no edge/bundle mesh in octree payload today

`isLeaf` and `isBoundary`:
- `isLeaf=true` means no children; currently mostly informational on client side
- `isBoundary` is a local density flag per cell (not a global graph shell)
- renderer uses `isBoundary` to vary nebula jitter/weight for texture

## 14. Deep-Dive Reference

For the full unsummarized systems explanation (dirty-node lifecycle, worker internals, octree addressing, UI traversal decisions, and step-by-step cost profile), see:

- `graph-system-deep-dive.md`
