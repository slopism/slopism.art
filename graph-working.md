# How the Graph Works

End-to-end: from 100k nodes in Postgres to pixels on screen.

---

## 1. Database Layer

**100,005 nodes** in Postgres (port 5433, Docker). Each node has 3D layout positions (`layoutX`, `layoutY`, `layoutZ`) computed by the layout worker's force-directed simulation.

The layout worker also pre-computes an **octree** over these positions:
- **1,423 cells** across 7 depth levels
- Stored in the `OctreeNode` table
- Each cell holds: bounding box, centroid, spread, geometric error, child IDs, and a `data` JSON blob containing an array of `positions` (the actual 3D points that belong to that cell)
- Additive LOD: no position duplicates across cells. A parent's positions + all descendants' positions = the full dataset

### Key numbers

| Table | Rows |
|-------|------|
| Node | 100,005 |
| Edge | 289,862 |
| OctreeNode | 1,423 |
| Cluster | 21 |
| Agent | 104 |

---

## 2. API Layer (Next.js API Routes)

Two endpoints serve octree data:

**`GET /api/v1/graph/tree`** — Returns the root cell (level 0)
- Queries `prisma.octreeNode.findFirst({ where: { level: 0 } })` with child IDs
- Root contains ~277 positions and pointers to ~8 children

**`GET /api/v1/graph/tree/:id`** — Returns a specific cell by ID
- Used by the client to progressively load children

**`GET /api/v1/graph/chain-overlay`** — Returns a highlighted chain path
- Array of 3D positions + node IDs for the amber chain line

Response shape (per cell):
```json
{
  "id": "octree-root",
  "level": 0,
  "bounds": { "minX": -250, "minY": -250, "minZ": -250, "maxX": 250, "maxY": 250, "maxZ": 250 },
  "geometricError": 500,
  "centroid": { "x": 0, "y": 0, "z": 0 },
  "spread": 500,
  "nodeCount": 100005,
  "childIds": ["child-1", "child-2", ...],
  "data": { "positions": [{ "id": "...", "x": 12.3, "y": -4.5, "z": 8.1, "isBoundary": false }, ...] }
}
```

Service: `apps/site/src/services/octree.service.ts`
Routes: `apps/site/src/app/api/v1/graph/tree/route.ts`, `.../[id]/route.ts`

---

## 3. Client Data Loading (GraphPanel)

`GraphPanel` is the React wrapper. It owns the data lifecycle but delegates all rendering to the imperative `GraphRenderer` class.

### Startup sequence

1. **Mount**: Creates `GraphRenderer`, calls `renderer.init()` (sets up WebGL, scene, camera, layers)
2. **Root fetch**: `useGraphData()` hook fires `GET /api/v1/graph/tree` via React Query
3. **Frame camera**: When root arrives, calls `renderer.frameBounds(root.centroid, root.spread)` — camera orbits at `spread * 6` distance
4. **Initial render**: Pushes root's ~277 positions to the renderer immediately
5. **Start traversal**: Creates an `OctreeTraversal` instance, runs it every 500ms

### Progressive loading (OctreeTraversal)

The traversal decides which octree cells to refine based on the camera:

**Three gates before a cell refines:**

1. **Frustum culling** — Is the cell's bounding box visible? Uses `THREE.Frustum.intersectsBox()`. Off-screen cells are kept at current LOD.

2. **Hemisphere bias** — Is the cell on the camera's side of the orbit pivot? Cells behind the pivot get up to 5x higher SSE threshold (they stay coarse because you're looking away from them).

3. **Screen-space error (SSE)** — `sse = (geometricError / distance) * screenFactor`. If SSE exceeds the threshold (300px default, adjusted by hemisphere), the cell refines. `screenFactor = canvasHeight / (2 * tan(fovY/2))`.

When a cell needs refinement:
- If all children are in cache → recurse into children
- If children are missing → keep showing current cell, add child IDs to `fetchIds`

Fetched children are added to a `cellCacheRef` map. Once all L1 (level 1) children are loaded, traversal stops (`massBuiltRef = true`) and all cached cells are used.

### Debouncing

Position pushes to the renderer are debounced:
- **2000ms** while fetches are in-flight (avoid rebuilding geometry mid-load)
- **200ms** when idle

### Chain overlay

`useChainOverlay()` independently fetches `GET /api/v1/graph/chain-overlay`. Once octree positions are ready (`positionsReady` state), the chain positions are passed to `renderer.setChainPositions()`.

---

## 4. Renderer Architecture (GraphRenderer)

Plain Three.js — no React Three Fiber. Imperative class that owns the full scene lifecycle.

### WebGL setup

```ts
new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,              // transparent canvas
  premultipliedAlpha: true,  // critical for compositing
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); // capped for perf
renderer.setClearColor(0x000000, 0);  // clear to transparent black
renderer.toneMapping = THREE.NoToneMapping;
```

The canvas is **transparent** — the graph composites over the page's dark background via the browser's normal alpha compositing. This is why premultiplied alpha matters everywhere.

### Camera

`PerspectiveCamera(60, aspect, 0.1, 50000)` wrapped in `OrbitControls`:
- Damping: 0.08
- Auto-rotate: 0.15 speed (slow drift)
- Distance range: 1–10,000 units
- Initial position: framed at `spread * 6` from the octree root centroid

### Render loop

```
requestAnimationFrame → loop():
  1. cameraController.update()      — OrbitControls damping + auto-rotate
  2. nebulaLayer.animate(delta)     — fade-in opacity ramp
  3. detailLayer.animate(delta)     — age increment for fade-in
  4. detailLayer.updateNearCamera() — proximity query (throttled 150ms)
  5. postProcessing.render()        — direct renderer.render() (bloom disabled)
```

### Scale-aware rendering

All layers compute uniforms from the data's spatial extent:
- `extent` = max of (xRange, yRange, zRange) of all positions
- Octree data: ~500 unit extent. Everything scales from this.

---

## 5. The Three Rendering Layers

All layers share the same blending model for transparent canvas compositing.

### Blending model (all layers)

```ts
blending: THREE.CustomBlending,
blendSrc: THREE.OneFactor,      // src * 1
blendDst: THREE.OneFactor,      // dst * 1  (additive)
blendSrcAlpha: THREE.OneFactor,
blendDstAlpha: THREE.OneFactor,
```

Shaders output **premultiplied alpha**: `gl_FragColor = vec4(color * alpha, alpha)`.

The browser then composites: `premultiplied_rgb + background * (1 - alpha)`. This gives correct transparent compositing — bright areas glow additively, alpha builds up to opaque where content is dense.

Why not standard alpha blending? Because overlapping soft sprites would show dark edges where alpha accumulates faster than color.

---

### Layer A: Nebula (renderOrder 0)

**The background galaxy cloud.** Static-ish — rebuilds only when new octree data arrives.

**Input**: ~1,400 octree cell positions
**Output**: ~7,000 points (each position × 5 jitter variants)

#### Geometry build

1. Compute spatial `extent` from positions bounding box
2. `avgSpacing = extent / cbrt(positionCount)` — average distance between points
3. `jitterRadius = avgSpacing * 0.6`
4. For each source position, generate 5 jittered copies:
   - Random offset within `jitterRadius` (deterministic PRNG, seed 42)
   - Size: `avgSpacing * 0.25 * (0.5 + random)` — varied for organic feel
   - Brightness: `0.08 + random * 0.12`

#### Material (ShaderMaterial)

Uniforms:
- `uColor`: `0x3a8a8a` (teal)
- `uPointScale`: `extent * 3`
- `uFogMax`: `extent * 8`
- `uGlobalOpacity`: ramps from 0 to 0.08 over ~0.7s (fade-in)

Vertex shader:
- Transforms to model-view space
- `gl_PointSize = aSize * (uPointScale / distance)` — perspective-scaled sprites
- Passes world position for procedural noise

Fragment shader:
- Soft circle: `smoothstep(1.0, 0.0, d)` where `d` = distance from point center
- Procedural noise: `hash(worldPos.xy * 0.1 + gl_PointCoord * 3.0)` breaks up smooth blobs
- Fog falloff: `1.0 - smoothstep(0.0, uFogMax, viewDistance)`
- Depth-based color shift: near = `uColor * 1.2` (brighter teal), far = `uColor * vec3(0.6, 0.8, 1.0)` (darker blue-teal)
- Final: `gl_FragColor = vec4(finalColor * alpha, alpha)` (premultiplied)

Config:
- `depthWrite: false`, `depthTest: false` — no Z-fighting, pure additive layering
- `frustumCulled: false` — always draw (single draw call, not worth culling)

---

### Layer B: Chain (renderOrder 9–10)

**The highlighted path.** Amber glow nodes + connecting line.

**Input**: ~10–15 3D positions from `/api/v1/graph/chain-overlay`
**Output**: 1 Points draw call (nodes) + 1 Line draw call (path)

#### Node points (ShaderMaterial, renderOrder 10)

Uniforms:
- `uColor`: `0xffaa44` (amber)
- `uGlowSize`: `8.0`
- `uPointScale`: `extent * 4`

Fragment shader:
- Soft circle with wide glow: `alpha = pow(smoothstep(1.0, 0.0, d), 0.5) * 0.8`
- The `pow(_, 0.5)` makes the falloff slower = wider glow
- Premultiplied output

#### Connecting line (LineBasicMaterial, renderOrder 9)

```ts
new THREE.LineBasicMaterial({
  color: 0xffaa44,
  opacity: 0.3,
  blending: CustomBlending,
  blendSrc: SrcAlphaFactor,  // note: SrcAlpha, not One
  blendDst: OneFactor,
  depthWrite: false,
})
```

Renders behind the glow points. Simple line strip connecting chain nodes in order.

---

### Layer C: Detail (renderOrder 2)

**Dynamic close-up points.** Appears when you zoom in, fades in smoothly.

**Input**: all ~1,400 stored positions, filtered by camera proximity
**Output**: up to 20,000 points (pre-allocated buffer, dynamic draw range)

#### Proximity query (every 150ms)

```
radius = max(10, cameraDistance * 0.4)
for each position:
  if distance² < radius²:
    add to buffer
    size = 1.0 + (d²/r²) * 3.0  (closer = smaller, farther = bigger)
    age = 0  (fresh — will fade in)
```

Uses `DynamicDrawUsage` buffers — position, size, and age are updated in-place and flagged `needsUpdate = true`. Draw range is set to the active count.

#### Fade-in animation (every frame)

Each point's `aAge` attribute increments by `delta * 2.0` per frame. At `AGE_SPEED = 2.0`, points reach full opacity in ~500ms.

Fragment shader uses `smoothstep(0.0, 1.0, vAge)` to fade in.

#### Material (ShaderMaterial)

Uniforms:
- `uColor`: `0x5abaaa` (slightly brighter teal than nebula)
- `uPointScale`: `extent * 0.2` (much smaller points than nebula)
- `uFogMax`: `extent * 3`
- `uGlobalOpacity`: `0.08`

Same blending model as nebula. Adds fine detail on top of the coarse nebula cloud.

---

## 6. Post-Processing

`EffectComposer` with `UnrealBloomPass` is **set up but disabled** (`bloomEnabled = false`).

The problem: bloom operates on an opaque render target, destroying the alpha channel needed for transparent canvas compositing. Until a selective bloom approach is implemented, the renderer falls through to direct `renderer.render(scene, camera)`.

Bloom config (for when it's re-enabled):
- Strength: 0.5
- Radius: 0.4
- Threshold: 0.9 (only bright chain points would bloom)

---

## 7. Render Order Summary

| Order | Layer | Draw calls | Points | Purpose |
|-------|-------|-----------|--------|---------|
| 0 | Nebula | 1 | ~7,000 | Background galaxy cloud |
| 2 | Detail | 1 | 0–20,000 | Close-up fine detail |
| 9 | Chain line | 1 | ~15 vertices | Amber connecting path |
| 10 | Chain points | 1 | ~15 | Amber glow nodes |

**Total: 3–4 draw calls, up to ~27,000 points.**

---

## 8. Data Flow Diagram

```
Postgres (100k nodes)
  │
  ▼
Layout Worker (force sim → octree build)
  │
  ▼
OctreeNode table (1,423 cells, 7 levels)
  │
  ▼
Next.js API routes (/api/v1/graph/tree, /tree/:id)
  │
  ▼
React Query (useGraphData hook)
  │
  ▼
GraphPanel (React wrapper)
  ├── OctreeTraversal (frustum + SSE + hemisphere → visible cells)
  ├── Progressive child fetching (root → L1 children → done)
  └── Debounced position push
        │
        ▼
  GraphRenderer.setPositions(~1,400 positions)
        │
        ├── computeExtent() → scale uniforms for all layers
        │
        ├── NebulaLayer.buildFromPositions()
        │     └── 1,400 → jitter × 5 → 7,000 points → THREE.Points
        │
        ├── DetailLayer (stored positions for camera queries)
        │     └── every 150ms: proximity filter → up to 20,000 points
        │
        └── ChainLayer (separate fetch via useChainOverlay)
              └── ~15 positions → THREE.Points + THREE.Line

  Render loop (rAF):
    OrbitControls.update() → animate layers → renderer.render()
        │
        ▼
  Transparent canvas (premultiplied alpha, ONE+ONE blending)
        │
        ▼
  Browser composites over page background (#0a0a0f)
```

---

## 9. File Map

```
apps/site/src/components/graph/
├── GraphPanel/GraphPanel.tsx    — React wrapper, data loading, traversal
├── GraphRenderer.ts             — Three.js scene lifecycle, render loop
├── types.ts                     — OctreeCellPosition, OctreeCell
├── hooks/
│   ├── useGraphData.ts          — Octree root + child fetching (React Query)
│   └── useChainOverlay.ts       — Chain overlay fetching (React Query)
├── layers/
│   ├── NebulaLayer.ts           — Background point cloud (static)
│   ├── DetailLayer.ts           — Camera-proximity points (dynamic)
│   └── ChainLayer.ts            — Highlighted chain path (amber)
└── systems/
    ├── CameraController.ts      — PerspectiveCamera + OrbitControls
    ├── OctreeTraversal.ts       — Foveated LOD traversal
    └── PostProcessing.ts        — EffectComposer (bloom disabled)

apps/site/src/services/
└── octree.service.ts            — Prisma queries for OctreeNode

apps/site/src/app/api/v1/graph/
├── tree/route.ts                — GET root octree cell
├── tree/[id]/route.ts           — GET child octree cell
└── chain-overlay/route.ts       — GET chain positions
```
