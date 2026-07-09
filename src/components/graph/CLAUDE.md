# components/graph/ — Graph visualization

The thesis made visible. A dark amorphous 3D cloud of AI-generated content with one amber chain — the human-curated path — lit through it. The contrast IS the argument: signal emerges from noise through human choice.

## Architecture — Plain Three.js, NOT R3F

The graph is a performance-critical particle system with custom shaders, post-processing, and 20k+ nodes. Plain Three.js gives direct GPU pipeline control. R3F's declarative model adds indirection without benefit here — you'd write imperative code via useRef/useFrame anyway.

React owns the page. The graph is a black box mounted into a div via ref. They communicate through a Zustand store — React never reaches into Three.js internals, Three.js never triggers React re-renders directly.

## Rendering Guide

The canonical rendering spec is `context/graph-v2.md`. Follow it for layer architecture, colors, blending modes, and tuning values.

## Dependencies

- **Three.js** — WebGL rendering. Imperative, not declarative.
- **Zustand** — shared state between graph renderer and React (store/).
- **React Query** — viewport data fetching (hooks/).

## Structure

```
graph/
├── GraphPanel/
│   └── GraphPanel.tsx          React wrapper: div ref + mount/unmount
├── GraphRenderer.ts            Plain class, NOT React. Owns Three.js scene.
├── layers/
│   ├── NebulaLayer.ts          Layer A: static point cloud — the dark mass
│   ├── ChainLayer.ts           Layer B: amber chain highlight
│   ├── DetailLayer.ts          Layer C: dynamic points near camera
│   └── LabelLayer.ts           Cluster label sprites
├── systems/
│   ├── OctreeTraversal.ts      Screen-space error tree traversal + tile fetching
│   ├── PostProcessing.ts       Bloom (EffectComposer)
│   └── CameraController.ts     Orbit controls + framing
├── utils/
│   ├── softParticleTexture.ts  Gaussian falloff canvas texture
│   ├── colors.ts               Color palette constants
│   └── prng.ts                 Deterministic RNG for mock data
├── hooks/
│   ├── useGraphData.ts         React Query: octree data from API
│   └── useChainData.ts         React Query: chain detail for viewer
├── store/
│   ├── graphStore.ts           Zustand store definition
│   └── GraphStoreProvider.tsx  Provider wrapping the store
├── mock/
│   └── generateMockGraph.ts    Deterministic mock graph generator
└── types.ts                    GraphNode, GraphEdge, GraphCluster, etc.
```

## The Three Rendering Layers

| Layer | What | Technique |
|-------|------|-----------|
| **Nebula** (A) | Dark amorphous mass (the slop) | Soft point sprites with premultiplied alpha, additive accumulation. Built from octree positions, rebuilt as more data loads. |
| **Chain** (B) | The amber path (the signal) | ShaderMaterial points (soft circle glow) + LineBasicMaterial path. Warm amber (0xffaa44). |
| **Detail** (C) | Individual sparkle near camera | Dynamic points, throttled 150ms, fade-in via aAge attribute. Brighter teal (0x5abaaa). |
| **Labels** | Cluster map annotations | Canvas-textured Sprites at centroids, fade at close zoom. |

All layers use premultiplied alpha output with CustomBlending (ONE+ONE) for correct compositing on transparent canvas.

## Key Boundaries

**GraphRenderer.ts** — core class, NOT React. Constructor takes DOM element. Exposes: `init()`, `dispose()`, `setData(mockData)`, `setPositions(octreePositions)`, `frameBounds(centroid, spread)`, `resize(w, h)`.

**GraphPanel.tsx** — thin React wrapper. Renders `<div ref />`. Mount → create renderer, init. Unmount → dispose. Pipes octree data from React Query to `renderer.setPositions()`. Falls back to mock data when octree unavailable.

**Each Layer** — class taking `THREE.Scene` in constructor. `dispose()` for cleanup. Scale-aware via `uPointScale` uniform computed from data extent.

## Progressive data loading — hierarchical octree traversal

Client never loads the full graph. Traverses a server-built octree using screen-space error.

- **Root** loaded on init. Contains ~277 positions.
- **L1 children** fetched next, adding ~1100 more positions.
- **Nebula rebuilds** as more data arrives (not "build once").
- Traversal stops after L1 to keep nebula coarse. Detail layer handles zoom-in.

## Post-Processing

Bloom is the critical effect. Threshold set so only the amber chain blooms — the nebula stays dark. Currently disabled pending transparent canvas + bloom compositing solution.

## Scale constraint — 100M+ nodes

The graph will have **100 million+ nodes**. Every rendering decision must account for this:

- **The octree is the LOD system.** 100M nodes get compressed to ~1000 representative positions. The renderer NEVER sees the full dataset.
- **The nebula fakes the mass.** ~1000 soft additive point sprites create a volumetric cloud effect.
- **ALL visual computation must happen on the GPU.** Custom ShaderMaterials, no CPU geometry generation.
- **No O(n²) algorithms.** No brute-force kNN, no pairwise distance computation.
- **Scale-aware sizing.** Point sizes use `uPointScale` uniform computed from data extent, not hardcoded values. This handles both mock (~30 unit extent) and octree (~500 unit extent) data.

## Performance patterns

- **ONE draw call per layer.** `THREE.Points` with `BufferGeometry`. 100k particles trivial.
- **Typed arrays for GPU data.** API response → Float32Array for positions, colors, sizes.
- **Depth write OFF.** Particles layer through each other without z-fighting.
- **Shader-based LOD.** Fade elements in vertex/fragment shader, not by mounting/unmounting.

## Rules

1. **Plain Three.js. No R3F.** GraphRenderer is an imperative class. React touches only GraphPanel.tsx, hooks/, and store/.
2. **`"use client"` on GraphPanel + hooks + store.** Everything else is plain TypeScript — no React.
3. **Layer classes, not React components.** Each layer: `update()`, `animate()`, `dispose()`.
4. **ONE draw call per layer.** Points, not individual meshes. BufferGeometry with typed arrays.
5. **Zustand for shared state.** `useGraphStore` bridges graph and React. No prop drilling, no React Context.
6. **No Tailwind inside the renderer.** Three.js materials use hex color values from `utils/colors.ts`.
7. **Data from React Query hooks.** Viewport data via hooks/. GraphPanel pipes data to renderer.
8. **Named exports only.** Barrel from index.ts where appropriate.
9. **3D native.** All positions are (x, y, z). Octree traversal in 3D.
10. **Premultiplied alpha output.** All shaders output `vec4(color * alpha, alpha)` with CustomBlending (ONE+ONE). This ensures correct compositing on transparent canvas.
