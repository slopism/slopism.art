# Graph System Deep Dive

This document is the detailed systems explanation for the graph stack in this repo.
It is written as an operational model, not a design pitch.

## 0. Reading Guide

If you need a short orientation first, read `graph-system-index.md`.
Use this file when you need exact behavior and why specific artifacts appear in UI.

## 1. End-To-End Model

There are two connected pipelines:

1. Spatial pipeline (point cloud / octree / LOD)
2. Curation pipeline (chain candidate / chain overlay / labels)

Simplified flow:

1. Nodes and edges are created/voted.
2. Affected nodes are marked dirty (`layoutDirtyAt`).
3. Layout worker recomputes positions for dirty neighborhoods.
4. Worker updates clusters and rebuilds octree from all positioned nodes.
5. UI fetches octree root, traverses/fetches children by camera-driven LOD.
6. UI samples capped point sets and sends them to renderer layers.
7. Chain overlay is fetched separately and drawn on top of nebula.

## 2. Database Primitives

Primary tables/fields involved:

- `Node.layoutX`, `Node.layoutY`, `Node.layoutZ` (spatial position)
- `Node.layoutDirtyAt` (dirty queue flag)
- `Node.layoutUpdatedAt` (last settled layout timestamp)
- `Node.clusterId` and `Cluster` table (cluster assignment/summary)
- `OctreeNode` table (hierarchical spatial index + payload)

`OctreeNode` stores:

- hierarchy: `id`, `parentId`, `children`
- geometry: bounds min/max
- LOD summary: `geometricError`, `centroid`, `spread`, `nodeCount`
- payload: `data` JSON

## 3. Dirty Node Lifecycle

### 3.1 What dirty means

A dirty node means:

- current stored position is potentially stale for current graph structure/weights
- node must be re-simulated before octree is trustworthy

Technically:

- dirty state = `Node.layoutDirtyAt` is non-null

### 3.2 Where dirty flags are set

- New node creation sets `layoutDirtyAt` (`apps/intake/src/services/node.service.ts`).
- New edge sets parent + child dirty (`apps/intake/src/services/edge.service.ts`).
- Vote updates mark chain nodes dirty (`apps/site/src/services/chain.service.ts`).
- Seed paths can create pre-positioned but dirty nodes (then fast-settle handles them).

### 3.3 Queue behavior

The worker fetches dirty nodes ordered by oldest dirty timestamp first:

- `fetchDirtyNodes(limit)` filters `layoutDirtyAt != null`
- ordered ascending by `layoutDirtyAt`
- current batch size: 50

### 3.4 Dirty -> settled transition

When simulation writes positions:

- updates `layoutX/Y/Z`
- sets `layoutUpdatedAt = now`
- clears `layoutDirtyAt = null`

That transition is done in `writePositions(...)`.

### 3.5 Why `layoutUpdatedAt` exists separately

`layoutUpdatedAt` is used as an incremental watermark for:

- "what recently settled since last octree pass?"

So dirty clearing and octree maintenance are decoupled but chained by timestamp.

## 4. Layout Worker Internals

Main loop is in `apps/layout-worker/src/index.ts`.

## 4.1 Boot path: fast settle

On startup, worker tries:

- bulk-clear dirty flags for nodes that already have positions
- set `layoutUpdatedAt` for them
- build octree immediately

Purpose: avoid expensive re-simulation after seeding when positions are already valid.

## 4.2 Pass A: process dirty nodes

For each dirty node in batch:

1. Load 2-hop neighborhood (`nodes + edges`)
2. Prepare simulation data (masses, initial positions)
3. Run `d3-force-3d` for configured iterations
4. Write updated positions

Force simulation characteristics:

- link attraction weighted by `creditScore`
- many-body repulsion
- centering force
- mass-based damping
- early stop when velocity stabilizes

Current defaults from `settings.ts`:

- `SIMULATION_ITERATIONS = 100`
- `STABILITY_THRESHOLD = 0.01`
- `BASE_MASS = 1.0`

## 4.3 Pass B: maintenance on settled nodes

After dirty pass completes, worker runs octree maintenance:

1. Fetch up to 5000 settled nodes since `lastOctreePass`
2. Run DBSCAN in 3D (grid-accelerated neighborhood lookup)
3. Compute cluster descriptors (PCA-like shape descriptor per cluster)
4. Persist cluster rows + node cluster assignments
5. Fetch all positioned nodes
6. Rebuild octree from all positioned nodes
7. Propagate summaries
8. Rewrite `OctreeNode` table (`deleteMany + createMany`)

Important current behavior:

- octree update is global rebuild, not localized patching
- this makes implementation simple but cost scales with total positioned nodes

## 5. Octree Structure In This Repo

## 5.1 Addressing and IDs

Cell IDs are path-like:

- `root`
- `root-2`
- `root-2-7`
- `root-2-7-3`

DB IDs are prefixed:

- `octree_root-2-7`

Each segment (`0..7`) is one octant choice at that depth.

So "two indices vs three indices" means:

- two indices => level/depth 2 (coarser)
- three indices => level/depth 3 (finer)

## 5.2 Why path IDs instead of `i/j/k`

This structure is adaptive+sparse, not a dense regular grid.

Path ID advantages:

- direct parent-child linkage
- direct DB lookup by existing node ID
- no coordinate-to-node translation layer needed

`i/j/k` addressing is natural for dense regular grids, but this tree only materializes cells that exist.

## 5.3 What is stored per cell

Per cell:

- bounds
- `centroid`, `spread`, `nodeCount`, `geometricError`
- `childIds`
- payload `data = { isLeaf, positions }`

`positions` is additive LOD ownership:

- internal cells keep sampled subset
- leaves keep remaining points
- union of all cells reconstructs full point set (without duplicates by design)

## 5.4 `isLeaf` and `isBoundary`

`isLeaf`:

- true when cell has no children
- currently mostly informational client-side (client typically checks `childIds.length`)

`isBoundary`:

- computed locally inside each cell by neighbor density
- sparse local points tagged as boundary
- used by nebula rendering as texture weight/jitter hint
- not a global surface envelope of the whole graph

## 5.5 No edge geometry in octree payload

Current octree payload contains point samples only.
It does not carry:

- edge line geometry
- edge bundles
- triangulated surface meshes

Implication:

- a true shell that follows both node clusters and linking branches cannot be reconstructed from current octree payload alone.

## 6. API Retrieval Layer

Current endpoints:

- `GET /api/v1/graph/tree` -> returns root octree node
- `GET /api/v1/graph/tree/:id` -> returns a specific cell by ID

Why UI can traverse without coordinates:

- each response includes explicit `childIds`
- UI requests those IDs directly when refinement demands it

No `(i,j,k)` math is performed in client API selection.

## 7. UI Traversal, Selection, And Fetch Decision

Traversal system: `OctreeTraversal`.

Each cycle:

1. start from currently loaded root
2. for each candidate cell, apply:
   - frustum gate
   - hemisphere bias gate (relative to camera/pivot side)
   - screen-space-error (SSE) gate
3. output:
   - `renderCells` (what to draw now)
   - `fetchIds` (child nodes needed but not loaded)

SSE formula used:

- `sse = (cell.geometricError / distanceToCamera) * screenFactor`

Decision:

- low SSE or no children -> render cell
- high SSE + children loaded -> recurse into children
- high SSE + children missing -> render parent temporarily and fetch child IDs

So UI decides "which section it requires" by camera-view quality criteria, not by absolute coordinates.

## 8. Sampling Before Rendering

Even loaded cells are not rendered fully.
`GraphPanel` applies caps and sampling:

- max render positions
- anchor budget (pinned root/root-children)
- dynamic budget (currently visible cells)
- contour budget

This cap/sampling stage is one reason visual topology can morph when moving/zooming:

- visible cell set changes
- cache membership changes
- sampled subsets change

## 9. Layer Data Dependencies

Nebula layer:

- consumes sampled octree positions
- uses `isBoundary` for weight/jitter texture shaping

Detail layer:

- consumes stored positions
- re-samples near camera only

Chain layer:

- separate overlay from chain node positions (`Node.layout*` for selected chain IDs)

Labels:

- fetched by focused node IDs
- text snippet + position

Topology/contour debug layer:

- built from sampled points currently in client context
- not from edge-aware manifold reconstruction

## 10. Cost Model: Heavy vs Lightweight

All timings below are operational estimates, not measured benchmarks.
Actual values depend on DB host, CPU, memory, and network locality.

### 10.1 Per-step qualitative cost

- Dirty-node fetch (`<=50`): lightweight
- Neighborhood fetch (2-hop for each dirty): medium to heavy
- Force sim: medium to heavy (depends on neighborhood size and iteration count)
- Position writes: medium (many DB updates in transaction)
- Settled fetch (`<=5000`): lightweight to medium
- DBSCAN (`<=5000`): medium
- Descriptor compute: lightweight to medium
- Cluster/assignment writes: medium
- Fetch all positioned nodes (`N_total`): heavy at scale
- Octree build over all positioned nodes: heavy at scale
- Octree table rewrite: heavy at scale

### 10.2 Reference scale scenarios for global octree stage

Let `N_total` = all positioned nodes.

- `N_total ~ 10k`: usually sub-second to low-seconds class end-to-end global stage
- `N_total ~ 100k`: usually seconds class
- `N_total ~ 1M`: multi-second to tens-of-seconds class

Dominant cost today at high scale is global rebuild + full table rewrite.

### 10.3 Reference dirty-batch scenarios

Let `D` = dirty nodes processed this pass (max 50), and `H` = avg 2-hop neighborhood size.

- small update (`D=1`, small `H`): fast, often dominated by DB round-trips
- moderate burst (`D~10`): simulation + writes become visible
- full batch (`D=50`, larger `H`): dirty-pass cost can be substantial before octree stage even starts

The octree global stage can still dominate if `N_total` is large.

## 11. Direct Answers To Your Questions

Why `.../tree/octree_root-2-7` instead of `octree/i/j/k`?

- because the system addresses sparse adaptive cells by tree path IDs and follows explicit `childIds`

Difference between two indices and three indices?

- more indices = deeper level = smaller/finer cell

How UI knows what to call if not coordinate-based?

- API returns `childIds`; UI follows those IDs directly

How UI decides which section it requires?

- traversal computes frustum + hemisphere bias + SSE per loaded cell
- high-error cells are refined, and missing children are fetched
