# StellarLinksLayer

Renders link structure for the constellation-style graph mode.

## Data sources

- Topology bundles from octree root (`topology.bundles`) for global branch structure.
- Current octree render positions for local link texture.

## Behavior

- Additive low-alpha line segments.
- Bundle lines are weighted and can bias toward gold for high-weight paths.
- Local link generation uses deterministic spatial cell anchors for stability.
