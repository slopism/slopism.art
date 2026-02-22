# StellarNodesLayer

Renders the cyan starfield node cloud for the constellation-style graph mode.

## Inputs

- Octree positions from `GraphRenderer.setPositions`.
- Global scale extent via `setScale`.

## Visual behavior

- Deterministic sampling from octree points.
- Soft additive glow points with size variation.
- Optional twinkle animation.
- Boundary points get stronger size/tone weighting.
