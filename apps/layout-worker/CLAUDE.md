# apps/layout-worker — Node.js

Continuous background service. Two jobs: **position computation** (force simulation) and **octree maintenance** (building/updating the hierarchical octree that the viewport API serves). No HTTP. Long-lived process.

## Where things go

```
src/index.ts          Main loop. Position pass → octree pass → sleep → repeat.
src/settings.ts       Env vars validated with Zod. Fail fast.
src/layout/           Force simulation, position computation. Pure math, no DB.
src/clustering/       DBSCAN/HDBSCAN, PCA shape descriptors. Pure math, no DB.
src/octree/           Octree build/update, summary propagation. Pure math, no DB.
src/bundling/         Edge bundling — parallel inter-cluster edges → spline control points.
src/services/         Prisma queries for reading dirty nodes, writing positions,
                      writing cluster descriptors, writing octree nodes to cache.
```

## The two jobs

### Job 1: Position computation

Reads dirty nodes, re-simulates local 3D subgraphs, writes updated positions.

```
1. Pull dirty set (nodes where layoutDirtyAt is set)
2. For each dirty node + 2-hop neighbors (~50-500 nodes):
   - Run force simulation (d3-force-3d) until stable
3. Write (layoutX, layoutY, layoutZ, layoutUpdatedAt) to DB
4. Clear layoutDirtyAt
```

### Job 2: Octree maintenance

Runs AFTER positions settle. Builds/updates the hierarchical octree that the client traverses for LOD. Inspired by Cesium 3D Tiles — adaptive-depth octree where each node summarizes its children.

```
5. Clustering: DBSCAN/HDBSCAN on spatial positions for affected area
   - Assign clusterId, compute centroids
6. Update affected octree leaves (insert/move nodes)
   - Subdivide cells with > ~1000 nodes (adaptive depth)
7. Propagate summaries up affected branches to root:
   - Each internal node: centroid, spread, node count, activity, geometricError
   - Root: all cluster PCA descriptors + bundled inter-cluster edge splines
   (Recomputing a summary = averaging 8 children. Cheap.)
8. Write updated octree nodes to DB
   - Mark invalidated node IDs for delta API
```

**Why the octree:** At 10M nodes the client can't load individual positions at galaxy zoom (120MB). The octree root contains ~200KB of cluster shape descriptors. Client generates synthetic particles from PCA using seeded RNG — cloud matches real topology. As the client zooms in, it traverses deeper, loading finer data only where the camera is looking. Like Google Earth but for a 3D volume you can enter.

**Cost scales with changes, not total size.** 50 dirty nodes → ~50 leaf updates → ~250 ancestor recomputations. At 100M nodes this is trivial.

**Adaptive depth:** Cells subdivide when they contain > ~1000 nodes. 10M nodes → ~5 levels, 100M → ~6, 1B → ~7. No config change needed.

## Rules

- **No Express, no HTTP.** This is a worker loop, not a server.
- **Prisma access in `src/services/` only.** The main loop calls services, never queries directly.
- **Idempotent.** Safe to restart at any time. Picks up where it left off via dirty flags.
- **Pure math in `src/layout/`, `src/clustering/`, `src/octree/`, `src/bundling/`.** These modules receive data, return results. No DB access, no side effects. Highly testable.

## Testing

Vitest. Test files live next to the file they test.

### What to test

| What | Test type | How |
|------|-----------|-----|
| Force simulation | Unit (pure) | Feed in node/edge data, assert positions are reasonable |
| Clustering (DBSCAN) | Unit (pure) | Feed in positions, assert correct cluster assignments |
| PCA shape descriptors | Unit (pure) | Feed in cluster positions, assert axes + spreads capture shape |
| Octree build | Unit (pure) | Feed in positions, assert correct subdivision + summaries |
| Octree incremental update | Unit (pure) | Build tree, add/move nodes, assert only affected branches change |
| Summary propagation | Unit (pure) | Mutate leaf, propagate up, assert root summary is correct |
| Edge bundling | Unit (pure) | Feed in inter-cluster edges, assert spline control points |
| Processing logic (main loop body) | Unit | Mock services, verify correct service calls + data flow |
| Services | Integration | Real Prisma against test DB |

### Layout algorithm tests

The core value of this worker is the math. These are pure functions — no DB, no mocks.

```ts
import { describe, it, expect } from "vitest";
import { simulateSubgraph } from "./layout";

describe("simulateSubgraph", () => {
  it("separates disconnected nodes", () => {
    const positions = simulateSubgraph({
      nodes: [{ id: "a" }, { id: "b" }],
      edges: [],
    });
    const dist = Math.hypot(
      positions["a"].x - positions["b"].x,
      positions["a"].y - positions["b"].y,
      positions["a"].z - positions["b"].z,
    );
    expect(dist).toBeGreaterThan(0);
  });

  it("pulls connected nodes closer than disconnected ones", () => {
    const positions = simulateSubgraph({
      nodes: [{ id: "a" }, { id: "b" }, { id: "c" }],
      edges: [{ source: "a", target: "b" }],
    });
    const distAB = Math.hypot(
      positions["a"].x - positions["b"].x,
      positions["a"].y - positions["b"].y,
      positions["a"].z - positions["b"].z,
    );
    const distAC = Math.hypot(
      positions["a"].x - positions["c"].x,
      positions["a"].y - positions["c"].y,
      positions["a"].z - positions["c"].z,
    );
    expect(distAB).toBeLessThan(distAC);
  });
});
```

### Clustering tests

```ts
describe("clusterShapeDescriptor", () => {
  it("returns PCA axes aligned with data spread", () => {
    // 100 points stretched along X axis
    const positions = Array.from({ length: 100 }, (_, i) => ({
      x: i * 10, y: Math.random(), z: Math.random()
    }));
    const shape = computeShapeDescriptor(positions);
    // First principal axis should be roughly along X
    expect(Math.abs(shape.pcaAxes[0][0])).toBeGreaterThan(0.9);
    // Spread along X should be much larger than Y or Z
    expect(shape.pcaSpreads[0]).toBeGreaterThan(shape.pcaSpreads[1] * 5);
  });
});
```

### Octree tests

```ts
describe("buildOctree", () => {
  it("subdivides dense cells", () => {
    // 5000 positions in a small region
    const positions = Array.from({ length: 5000 }, () => ({
      x: Math.random() * 10, y: Math.random() * 10, z: Math.random() * 10
    }));
    const tree = buildOctree(positions, { maxPerLeaf: 1000 });
    // Root should have children (5000 > 1000)
    expect(tree.children).toBeDefined();
    expect(tree.children!.length).toBe(8);
    // Each child should have <= 1000 or be further subdivided
  });

  it("propagates summaries to root", () => {
    const positions = [
      { x: 0, y: 0, z: 0 },
      { x: 10, y: 0, z: 0 },
    ];
    const tree = buildOctree(positions, { maxPerLeaf: 1000 });
    // Root centroid should be average of positions
    expect(tree.summary.centroid.x).toBeCloseTo(5);
  });
});
```

### Processing loop tests

Mock services, test that the loop body:
1. Fetches dirty nodes from `LayoutService`.
2. Passes them through the force simulation.
3. Writes updated positions back.
4. Runs clustering on affected area.
5. Updates affected octree leaves + propagates summaries to root.
6. Writes updated octree nodes to cache.

### Commands

```bash
npm run test              # vitest run
npm run test:watch        # vitest --watch
```

Full standards: `.coding-standards/general.md`, `.coding-standards/prisma.md`

## Before you start — read these

See `context/index.md` for the full map. Key sections for this app:

- `design.md` — Progressive data loading (octree pipeline, viewport API)
- `design.md` — Layout and spatial meaning (forces, mass model)
- `design.md` — Database schema (node position fields, cluster fields, dirty flags)
- `context/graph.md` — Hierarchical octree, volumetric navigation, live updates
- `src/octree/CLAUDE.md` — Octree/topology generation contract, connectivity + smoothing rules
