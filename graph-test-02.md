# Graph Visual Direction

## The thesis in one sentence

A monochrome dark mass of raw, unjudged machine output with a single golden trace of human judgment cutting through it.

---

## Color rule

The design system states: **"Gold as the only color. Everything is monochrome except the gold accent. No other hues."**

This is non-negotiable. The teal was a mistake. The nebula must use the same color language as the rest of the page: the greys and near-blacks already in the palette, with the same ambient warm/cool tint the page already uses.

### Reference palette (from the site design system)

| Token | Hex | Role |
|-------|-----|------|
| `app-bg` | `#0a0a0f` | Page background |
| `app-elevated` | `#12121a` | Elevated surfaces |
| `app-border` | `#1f1f2a` | Dividers, borders |
| `app-muted` | `#8a8678` | Secondary text |
| `app-subtle` | `#5a5650` | Tertiary text |
| `app-accent` | `#d4a82a` | Gold — the only color |
| Ambient warm wash | `rgba(196, 122, 24, 0.08)` | Upper-left page gradient |
| Ambient cool wash | `rgba(30, 40, 68, 0.1)` | Lower-right page gradient |

### Graph element colors

| Element | Color | Reference |
|---------|-------|-----------|
| Nebula dense core | `#12121a` to `#1f1f2a` | Between `app-elevated` and `app-border`. Just barely distinguishable from background. |
| Nebula sparse edge | `#0e0e14` to `#12121a` | Barely above `app-bg`. A suggestion of presence, not a shape. |
| Nebula warm tint (subtle) | `rgba(196, 122, 24, 0.03)` | Same hue as the page's ambient gold wash, but at ~1/3 intensity. Applied subtly to parts of the cloud. |
| Nebula cool tint (subtle) | `rgba(30, 40, 68, 0.05)` | Same hue as the page's ambient blue wash, at half intensity. Applied subtly to other parts of the cloud. |
| Nebula noise grain | Same grey range as above | The grain IS the cloud. No separate color. |
| Chain nodes | `#d4a82a` (`app-accent`) | The only saturated, bright element in the scene. |
| Chain connecting line | `rgba(212, 168, 42, 0.3)` | Matches the page's existing gold-at-30% pattern (used on borders elsewhere). |
| Detail layer points (future) | `#8a8678` (`app-muted`) | Warm grey. Visible at street zoom only. Not gold, not bright. |

### Why this works

The nebula lives in the same tonal space as the rest of the page. It uses the greys the viewer has already seen in borders, elevated surfaces, and scrollbar thumbs. The warm/cool ambient tints tie it to the page's existing atmosphere gradients. The cloud feels like part of the room, not a foreign rendering bolted on top.

The viewer should see: **a dark, structured mass that belongs to the page — and gold.** Nothing else.

---

## Default zoom: the landing experience

When the graph page loads, the camera must frame the nebula so it fills approximately 80% of the graph panel (left side of the split layout).

### Framing logic

1. Read the octree root's bounding box (you have `bounds` with min/max XYZ)
2. Compute the sphere that encloses that box (center = centroid, radius = half diagonal)
3. Compute the camera distance needed so that sphere fills 80% of the panel's vertical FOV:
   ```
   distance = (radius / sin(fov/2)) * 1.1
   ```
   The 1.1 factor adds slight breathing room so the cloud doesn't clip at edges.
4. Position camera at that distance from the centroid, looking at the centroid.
5. This should be the **initial and default** camera position. If the user hasn't interacted, this is what they see.

### Why this matters

The cloud must feel like it occupies the space. It's pressing against the frame. The viewer should feel "there's a lot in here" not "there's a small thing floating in darkness." The surrounding black is the void beyond the graph, not negative space within it.

---

## Nebula rendering approach

### Architecture: density map + noise composite

Two stages, as established:

**Stage 1 — Density map (offscreen, low resolution)**

- Render octree-derived positions as white dots onto a `WebGLRenderTarget` at 256×256
- Same camera, same projection as the main scene
- Two-pass separable gaussian blur
- Blur radius: start at 6–8 pixels, tune until the shape feels continuous but not diffuse
- Output: greyscale texture. Bright = dense graph region. Dark = sparse or empty.

**Stage 2 — Noise composite (fullscreen quad)**

- Reads blurred density map via screen-space UV
- Multiplies procedural noise by density value (proportional, NOT thresholded)
- Outputs monochrome grey tinted with the density value
- Dense areas are brighter grey with visible grain. Sparse areas are nearly invisible with faint grain. Zero-density areas are transparent black.

### Density mapping: proportional, not binary

This is critical. The density map value should map **linearly** (or with a gentle curve) to output brightness. Do NOT clamp or step it. The whole point is that the viewer can see density variation within the cloud: dense cores are slightly brighter, sparse bridges are dimmer, edges dissolve gradually.

```glsl
// Good: proportional
float alpha = density * noiseValue * uOpacity;

// Bad: binary threshold
float alpha = step(0.1, density) * noiseValue * uOpacity;
```

### Noise characteristics

The noise must NOT have a visible flow direction. Requirements:

- **Isotropic**: no streaks, no bands, no directional patterns
- **World-space seeded**: the noise should sample from the fragment's reprojected world position, not from screen UV. This prevents the grain from sliding when the camera orbits.
- **Fine grain**: the noise frequency should be high enough that individual grains are 1–3 pixels at screen resolution. Think analog TV static, not Perlin clouds.
- **Subtle variation**: the noise modulates brightness within a narrow range. It should give the cloud a grainy texture, not make it look like a random pattern.

```glsl
// Hash-based white noise from world position
float grain = hash(worldPos.xy * highFrequency + worldPos.yz * anotherFrequency);
```

If the noise needs to animate slightly (subtle shimmer, like real static), animate the hash seed slowly: `hash(worldPos.xy * freq + uTime * 0.01)`. The motion should be barely perceptible. Not a screensaver. A slight restlessness.

### Opacity range

The brightest point in the nebula (densest cluster core) should reach approximately the `app-border` value (`#1f1f2a`). The sparse edges should barely exceed `app-bg` (`#0a0a0f`).

| Zone | Approximate RGB | Design token reference |
|------|----------------|----------------------|
| Background (zero density) | `rgb(10, 10, 15)` | `app-bg` |
| Sparse edge | `rgb(14, 14, 20)` | Just above `app-bg` |
| Mid density | `rgb(18, 18, 26)` | `app-elevated` |
| Dense core | `rgb(31, 31, 42)` | `app-border` |

These are very subtle differences. The cloud should be felt as much as seen. It's a presence in the darkness, not an object on the darkness. The warm/cool ambient tints add the faintest color variation on top of these greys, tying the cloud to the page's existing atmosphere.

---

## Zoom dynamics

Three zoom levels with smooth crossfade between layers.

### Galaxy zoom (default, landing)

| Layer | Opacity | Behavior |
|-------|---------|----------|
| Nebula | 100% | Full cloud fills panel. Density gradient visible. Grain texture visible. |
| Chain | 100% | Gold nodes glow. Connecting line visible. Chain is the only bright element. |
| Detail | 0% | Not visible. Not rendered. |

This is the primary art experience. A viewer who never zooms should still get the full thesis: dark mass, golden trace.

### Mid zoom (user has zoomed in partially)

| Layer | Opacity | Behavior |
|-------|---------|----------|
| Nebula | Fading (100% → 0%) | Cloud provides context at edges of view. Dissolves as camera approaches. |
| Chain | 100% | Nodes slightly larger. Connecting line clearer. |
| Detail | Fading in (0% → 100%) | Individual graph nodes appear as small warm-grey points. |

The crossfade should use camera distance relative to the octree root spread:

```
nebulaOpacity = smoothstep(spread * 1.0, spread * 3.0, cameraDistance)
detailOpacity = 1.0 - nebulaOpacity
```

When the camera is at 3× spread or more, full nebula. When it's at 1× spread or closer, full detail. In between, crossfade.

### Street zoom (user has zoomed in close)

| Layer | Opacity | Behavior |
|-------|---------|----------|
| Nebula | 0% | Gone. Not rendered (skip the density map pass entirely for performance). |
| Chain | 100% | Nodes large. Text visible on hover. |
| Detail | 100% | Individual nodes visible. Warm grey points. Hover shows text fragment. |

At this level the viewer is reading individual fragments. The "mass" feeling is replaced by "these are actual pieces of text, most of them mediocre." That's the perceptual shock: what felt like an abstract dark mass is actually thousands of individual bad sentences. Detail points use `app-muted` (`#8a8678`) — warm grey, never gold. Gold is reserved for the chain.

---

## Chain rendering adjustments

The chain must be the only saturated, bright element at every zoom level. Current chain rendering notes:

- **Node points**: gold (`#d4a82a`), soft glow, moderate size. Should be clearly visible against the grey cloud but not cartoonishly large.
- **Connecting line**: gold at low opacity (~0.3). Thin. Behind the node points in render order.
- **At galaxy zoom**: chain should read as a golden thread. Small nodes, thin line. The emphasis is on the trace through the mass, not on individual chain nodes.
- **At mid zoom**: nodes grow slightly. The chain becomes the navigational anchor.
- **At street zoom**: nodes are prominent. Text associated with each node becomes readable.

---

## Performance budget

Target: nebula layer costs < 2ms per frame total.

| Step | Draw calls | Resolution | Cost |
|------|-----------|------------|------|
| Density map render | 1 | 256×256 | < 0.5ms |
| Blur H | 1 | 256×256 | < 0.2ms |
| Blur V | 1 | 256×256 | < 0.2ms |
| Noise composite | 1 | Screen res | < 1ms |
| **Total** | **4** | | **< 2ms** |

### Optimization: camera dirty flag

The density map and blur only need to re-render when the camera moves. Since auto-rotate is very slow (0.15 speed), "moved" should be defined as "camera position changed by more than X units since last density render." During still moments, the nebula is a cached texture. Cost drops to one fullscreen quad (the noise composite) reading from the cached blur texture.

If even the noise composite is too expensive when idle, cache the final composite too and only invalidate on camera move. Then cost during idle = 0 draw calls for the nebula.

---

## What "done" looks like

A viewer opens the graph page and sees:

1. A dark, monochrome, grainy mass filling most of the left panel. It uses the same grey tones as the rest of the page (`app-elevated` to `app-border` range) with faint warm/cool tints matching the page's ambient gradients. It has visible density variation: some regions are slightly brighter (denser clusters), others dissolve into the background. The grain gives it a static/noise texture that reads as "raw signal" not "beautiful cloud." The nebula feels like part of the page atmosphere, not a foreign object rendered on top of it.

2. A golden chain of warm, glowing points with a thin connecting line threading through the dark mass. This is the only color. The only brightness. The only warmth.

3. On the right panel, the chain's text. On the bottom, upvote/skip.

4. If they orbit, the cloud rotates with them, maintaining its shape (density map re-renders from new angle). The grain doesn't slide or streak.

5. If they zoom in, the cloud gradually fades and individual warm-grey points emerge, eventually revealing individual text fragments.

6. At no zoom level does any element compete with the gold for visual attention. The gold is the event. Everything else is context.

---

## Summary of changes from current state

| What | Current | Target |
|------|---------|--------|
| Nebula color | Teal (`#3a8a8a`) | Page greys: `app-elevated` to `app-border` range (`#12121a` to `#1f1f2a`) with subtle warm/cool ambient tints matching existing page gradients |
| Color palette | Teal + gold | Monochrome (existing page greys) + gold only |
| Default framing | Cloud floats small in center | Cloud fills 80% of panel |
| Density mapping | Binary-ish | Proportional (linear density → brightness) |
| Noise direction | Directional (visible flow) | Isotropic (world-space seeded hash) |
| Zoom behavior | Nebula tries to work at all distances | Nebula fades out, detail layer fades in |
| Peak nebula brightness | Too high (competing with gold) | Peak at `app-border` (`#1f1f2a`) — ~15-20% above `app-bg` |