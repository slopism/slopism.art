# components/graph/ — Graph visualization

The thesis made visible. A dark amorphous 3D cloud of AI-generated content with one golden chain — the human-curated path — lit through it. The contrast IS the argument: signal emerges from noise through human choice.

## Architecture — Plain Three.js, NOT R3F

The graph is a performance-critical particle system with custom shaders, post-processing, and 20k+ nodes. Plain Three.js gives direct GPU pipeline control. R3F's declarative model adds indirection without benefit here — you'd write imperative code via useRef/useFrame anyway.

React owns the page. The graph is a black box mounted into a div via ref. They communicate through a Zustand store — React never reaches into Three.js internals, Three.js never triggers React re-renders directly.

## Dependencies

- **Three.js** — WebGL rendering. Imperative, not declarative.
- **Zustand** — shared state between graph renderer and React (store/).
- **React Query** — viewport data fetching (hooks/).

## Structure

```
graph/
├── GraphPanel.tsx              React wrapper: div ref + mount/unmount
├── GraphRenderer.ts            Plain class, NOT React. Owns Three.js scene.
├── layers/
│   ├── CloudLayer.ts           Soft particle system — the dark mass
│   ├── EdgeLayer.ts            Bundled inter-cluster + intra-cluster edges
│   ├── NodeLayer.ts            Individual node point sprites
│   ├── ChainLayer.ts           Golden chain highlight + pulse animation
│   └── LabelLayer.ts           Cluster label sprites
├── shaders/
│   ├── softParticle.vert
│   ├── softParticle.frag
│   └── chainGlow.frag
├── systems/
│   ├── OctreeTraversal.ts      Screen-space error tree traversal + tile fetching
│   ├── LODSystem.ts            Crossfade between parent/child octree nodes
│   ├── PostProcessing.ts       Bloom + optional Bokeh
│   └── CameraController.ts     Orbit controls + fly-to animations
├── utils/
│   ├── softParticleTexture.ts  Gaussian falloff canvas texture
│   └── spatialIndex.ts         Octree for hover/click hit detection
├── hooks/
│   ├── useGraphData.ts         React Query: viewport data from camera
│   ├── useChainData.ts         React Query: chain detail for viewer
│   └── useSampleChain.ts       React Query mutation: next chain from feed
├── store/
│   ├── graphStore.ts           Zustand store definition
│   └── GraphStoreProvider.tsx  Provider wrapping the store
├── mock/
│   ├── generateMockGraph.ts    Deterministic 100k node generator
│   └── mockChains.ts           Pre-built chains for testing
└── types.ts                    GraphNode, GraphEdge, GraphCluster, etc.
```

## The Five Rendering Layers

| Layer | What | Technique |
|-------|------|-----------|
| **Cloud** | Dark amorphous mass (the slop) | Soft particle accumulation — thousands of large, nearly-transparent point sprites overlapping into an opaque organic shape |
| **Edges** | Structure, filaments | Pre-bundled splines (galaxy zoom), LineSegments (close zoom) |
| **Nodes** | Individual sparkle | Second Points system, smaller, higher opacity, crossfade on zoom-in |
| **Chain** | The golden path (the signal) | Bright gold points + spline + traveling pulse, always visible, bloom makes it glow |
| **Labels** | Cluster map annotations | Canvas-textured Sprites at centroids, fade at close zoom |

Each layer's visibility is driven by the octree traversal. Coarse (unrefined) cells show cloud + bundled edges. Refined cells show real nodes + intra-cluster edges. Crossfade during transitions (~300ms).

## Key Boundaries

**GraphRenderer.ts** — core class, NOT React. Constructor takes DOM element. Exposes: `init()`, `dispose()`, `setData(nodes, edges, clusters)`, `highlightChain(nodeIds)`, `highlightNode(nodeId)`, `flyTo(x, y, z)`, `resize(w, h)`. Subscribes to Zustand store. Reports camera changes back.

**GraphPanel.tsx** — thin React wrapper. Renders `<div ref />`. Mount → create renderer, init. Unmount → dispose. Pipes viewport data from React Query to `renderer.setData()`. No Three.js knowledge.

**Each Layer** — class taking `THREE.Scene` in constructor. `update(data)` rebuilds geometry. `setVisibility(opacity)` called by LODSystem per frame. `dispose()` for cleanup.

## Graph Store (Zustand)

Lives at `store/graphStore.ts`. ChainViewer and any other consumer uses `useGraphStore`.

**State:** `selectedChainId`, `selectedChainNodeIds`, `hoveredNodeId`, `hoveredSentenceIndex`, `cameraZoom`, `cameraBounds`, `graphReady`.

**Actions:** `selectChain(chainId, nodeIds)`, `hoverNode(nodeId | null)`, `hoverSentence(index | null)`, `updateCamera(zoom, bounds)`.

## Progressive data loading — hierarchical octree traversal

Client never loads the full graph. Traverses a server-built octree using screen-space error (like Google Earth / Cesium 3D Tiles).

- **Root** loaded once on init (~200KB). Contains cluster PCA descriptors for cloud rendering. Always rendered, never evicted.
- **Tree traversal** every frame: for each visible octree node, project `geometricError` to screen pixels. If too coarse → fetch children. Otherwise render and stop.
- **Mixed LOD in one frame:** nearby cells fully refined (real nodes + text), distant cells unrefined (cloud from PCA). The scene is a continuous gradient of detail.
- **Crossfade** parent → children over ~300ms as children load.
- **Pre-fetch** cells near refinement boundary before they're needed.
- **LRU eviction**, ~50-100 octree nodes cached. Root never evicted.
- **Delta updates** patch cached octree nodes in-place via `octree_invalidated` events.

## Post-Processing

Bloom is the critical effect. Threshold set so only the gold chain blooms — everything else stays dark. One threshold creates the entire visual hierarchy.

```
RenderPass → UnrealBloomPass → BokehPass (optional, close zoom) → OutputPass
```

## Scale constraint — 100M+ nodes

The graph will have **100 million+ nodes**. This is the most important constraint. Every rendering decision must account for this:

- **The octree is the LOD system.** 100M nodes get compressed to ~1000 representative positions via octree sampling. The renderer NEVER sees the full dataset.
- **The impostor layer fakes the mass.** It receives ~1000 positions and must create a dark, fibrous, hair-strand-like texture that looks like the reference image. The visual is an impostor — the graph is fake, only the chain and a few dots are real data.
- **ALL visual computation must happen on the GPU.** CPU-side geometry generation (kNN graphs, fan curves, etc.) does NOT scale. Use vertex/fragment shaders with DataTextures. Static geometry (planes), dynamic positioning via shaders.
- **No O(n²) algorithms.** No brute-force kNN, no pairwise distance computation. Grid spatial hash (O(n)) at most, but prefer pure shader approaches.
- **The texture must look like ordered hair strands** — directional, coherent fan structures radiating from hub points. NOT random noise, NOT fuzzy blobs. Reference: `context/graph-references/zoom-out-ex-1.jpg`.

## Performance patterns

- **ONE draw call per layer.** `THREE.Points` with `BufferGeometry`. 100k particles trivial.
- **Typed arrays for GPU data.** API response → Float32Array for positions, colors, sizes.
- **Depth write OFF on cloud.** Particles layer through each other without z-fighting.
- **Web Worker for heavy computation.** Data transforms off the main thread.
- **Shader-based LOD.** Fade elements in vertex/fragment shader, not by mounting/unmounting.
- **Frustum culling.** Manual bounds for custom instanced rendering.

## Testing

### Unit Tests (Vitest)

- **Data transforms:** API response → typed arrays for BufferGeometry. Verify positions, colors, sizes.
- **Octree traversal:** Given camera params + mock octree, verify correct cells refined/rendered.
- **Screen-space error:** Given geometricError + distance, verify correct refinement decisions.
- **Chain highlight logic:** Given chain node IDs + graph data, verify correct nodes/edges flagged.
- **Spatial index:** Given 3D positions and a ray, verify correct node selected.
- **Store transitions:** selectChain updates both chainId and nodeIds. hoverSentence sets hoveredNodeId.

### Visual Regression Tests (Playwright + screenshot)

Deterministic mock data (fixed seed, fixed positions). Screenshot at galaxy, neighborhood, street zoom. Compare against baseline. The soft particle accumulation is parameter-sensitive — visual regression catches accidental changes.

### Visual Tuning Loop — reference images

Reference images live at `context/graph-references/`. These are the visual target for the graph renderer — the dark cloud, the golden chain, the overall aesthetic. When tuning cloud particle parameters (opacity, size, color), bloom thresholds, or layer crossfades:

1. Render with deterministic mock data via Playwright
2. Screenshot at galaxy zoom
3. Compare against reference images in `context/graph-references/`
4. Tweak parameters, re-screenshot, repeat until the live render matches the references

## Phase 1 (mock)

- Static WebGL canvas with ~100 mock nodes + edges
- Cloud layer rendering with soft particles
- Basic orbit controls (pan, zoom, rotate in 3D)
- Click a node → show text in ChainViewer panel
- One golden chain highlighted through the dark mass
- Goal: prove the renderer works, cloud feels right, golden chain contrasts

## Rules

1. **Plain Three.js. No R3F.** GraphRenderer is an imperative class. React touches only GraphPanel.tsx, hooks/, and store/.
2. **`"use client"` on GraphPanel + hooks + store.** Everything else is plain TypeScript — no React.
3. **Layer classes, not React components.** Each layer: `update()`, `setVisibility()`, `dispose()`.
4. **ONE draw call per layer.** Points, not individual meshes. BufferGeometry with typed arrays.
5. **Zustand for shared state.** `useGraphStore` bridges graph and React. No prop drilling, no React Context.
6. **No Tailwind inside the renderer.** Three.js materials use `app-*` color tokens as hex values from a shared constants file.
7. **Data from React Query hooks.** Viewport data via hooks/. GraphPanel pipes data to renderer.
8. **Named exports only.** Barrel from index.ts where appropriate.
9. **3D native.** All positions are (x, y, z). Octree traversal in 3D. Camera goes inside the volume.
10. **Screen-space error for LOD.** No fixed distance thresholds. `OctreeTraversal.ts` computes per-cell refinement from `geometricError / distance × screen factor`. Dense areas refine sooner, sparse stay coarse.

Full rendering architecture: `context/graph.md`
