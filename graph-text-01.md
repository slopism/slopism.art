# Nebula Rendering: Density Map Approach

## What we have now

- **100,005 nodes** in Postgres with 3D layout positions
- **1,423 octree cells** across 7 levels, each containing position arrays
- **21 clusters** with centroids and PCA descriptors
- A **noise-based fragment shader** on point sprites that looks decent when there's enough data underneath it, but breaks down in sparse regions
- The golden **chain overlay** rendered as amber points + connecting lines

The current nebula is built from ~1,400 octree summary positions, jittered into point sprites. The problem: point sprites either look like blobs, static, or individual dots depending on parameters. We've been tuning for days and the fundamental issue is that point sprites are the wrong primitive for a continuous volumetric cloud.

The noise grain texture we landed on (image 3 in the latest round) is the closest to the right feel. The problem is that the cloud is thin or absent in regions where data actually exists, because the octree summaries don't represent the full density distribution.

## What we want

- A **dark, grainy, static-like cloud** that reads as "raw undifferentiated mass"
- The cloud must be **fitted tightly to where the actual graph data is** — no diffuse halos floating in empty space, no gaps where chains thread through
- The **golden chain** is the only bright, warm, saturated element — the cloud is desaturated, dark, and secondary
- **Stable**: the cloud shape does not change when a different chain is selected
- **Performant**: this is background. It should cost as little GPU time as possible so we have headroom for the chain layer, detail layer, and future interaction

## Core idea: screen-space density map

Instead of trying to make point sprites look volumetric, separate the problem into two stages:

### Stage 1 — Density map (offscreen, low resolution)

Render the graph's node positions as simple white dots onto a small offscreen texture (e.g. 256×256 or 512×512). Same camera, same projection. Each dot is a few pixels. No shading, no effects, just position → white pixel.

Then blur that texture with a gaussian pass. The blur radius is the single parameter that controls how tightly the cloud hugs the graph: small radius = tight contour, large radius = soft halo.

The result is a grayscale texture where bright areas = dense graph regions, dark areas = sparse or empty space. This texture IS the graph's shape, rendered from the current viewpoint.

### Stage 2 — Noise composite (fullscreen quad)

A fullscreen quad reads the blurred density map and uses it to modulate a procedural noise pattern. Where density is high, noise is visible (teal-tinted static grain). Where density is zero, output is transparent black.

The noise provides the grain/static texture. The density map provides the shape. Together they produce a fitted, grainy cloud that exactly follows the graph topology.

## Why this solves the problems

| Problem | How density map solves it |
|---------|--------------------------|
| Cloud doesn't match graph shape | The density map IS the graph — same positions, same camera |
| Chains outside the cloud | Chains are part of the same node set — they're always inside the density |
| Stability | Density map is built from all node positions, not from the selected chain |
| Blob/static/speck tradeoff | Noise provides texture, density provides shape — independent controls |
| Fit tightness | One parameter: blur radius |

## Performance considerations

### Density map rendering

Rendering 100k points at 256×256 with no shading is extremely cheap. No fragment shader complexity. No blending. Just vertex transform → white pixel. This is well under 1ms on any GPU.

However, if even that feels like too much, there are cheaper options:

- **Use octree positions at L2/L3** instead of all 100k nodes. ~5,000–10,000 points with slightly larger dot size gives nearly the same density distribution at a fraction of the vertex count.
- **Only re-render the density map when the camera moves.** If the camera is stationary (auto-rotate is slow), cache the texture and skip the render. Dirty-flag on camera change.
- **Render at 128×128** instead of 256×256. The blur will smooth out the low resolution anyway. The density map doesn't need fine detail — it's a shape mask.

### Blur pass

Two-pass separable gaussian blur (horizontal then vertical) on a 256×256 texture is negligible. Two draw calls, two fullscreen quads at low resolution. Well under 0.5ms.

If even that matters, options:

- **Downsample instead of blur.** Render at 512×512, then downsample to 128×128. The bilinear filtering acts as a cheap blur. Less control over radius but nearly free.
- **Blur once and cache.** Same dirty-flag approach — only re-blur when the density map changes.

### Noise composite

One fullscreen quad at screen resolution. The fragment shader reads the density map texture and computes procedural noise. This is the same cost as the current approach (actually cheaper because there are zero point sprites to rasterize).

### Total estimated cost

| Step | Draw calls | Resolution | Estimated time |
|------|-----------|------------|----------------|
| Density map render | 1 | 256×256 | < 0.5ms |
| Blur horizontal | 1 | 256×256 | < 0.2ms |
| Blur vertical | 1 | 256×256 | < 0.2ms |
| Noise composite | 1 | Screen res | < 1ms |
| **Total** | **4** | | **< 2ms** |

Compare to the current approach: 1 draw call with 7,000–140,000 point sprites, each running a fragment shader with noise hash, depth color shift, and fog. The density map approach is almost certainly cheaper.

## Alternative approaches (if the density map feels like overkill)

### Option A: Cluster ellipsoids in the shader

Pass the 21 cluster centroids + PCA axes + spreads as uniforms. The fullscreen noise shader computes distance-to-nearest-ellipsoid for each pixel. Inside an ellipsoid = dense, outside = falloff.

- **Pro**: No offscreen render target. No blur pass. Just one fullscreen quad.
- **Con**: 21 ellipsoids may not capture fine topology (bridges between clusters, tendrils, irregular shapes). The cloud would look like 21 overlapping blobs.

### Option B: Pre-baked density texture

Render the density map once on the server side (or at build time) as a 2D texture from a fixed camera angle. Ship it as a static asset. On the client, project it onto the scene.

- **Pro**: Zero runtime cost for density computation.
- **Con**: Only works from one viewpoint. Breaks when the user orbits. Only viable if the camera is locked (not the case here).

### Option C: Signed distance field (SDF) of the graph

Pre-compute a 3D SDF (64×64×64 or 128³) from the node positions. Upload as a 3D texture. The noise shader ray-marches through it.

- **Pro**: True 3D volumetric. Works from any angle. Very tight fit.
- **Con**: 3D textures are heavier. Ray-marching is more expensive per pixel. Needs recomputation when the graph changes. Probably overkill for this use case.

## Recommendation

Start with the screen-space density map (Stage 1 + Stage 2). It's the simplest approach that gives tight fit, stable shape, and good performance. Use octree L2/L3 positions (~5,000–10,000 points) as the density source to avoid loading all 100k positions to the client.

The blur radius is the creative control. Start at ~8 pixels at 256×256 resolution and adjust until the cloud feels right: tight enough to follow the topology, soft enough to read as a continuous mass rather than individual dots.

If it works, the nebula layer becomes: 4 draw calls, < 2ms, one tuning parameter. Everything else (chain layer, detail layer, interaction) gets the remaining frame budget.