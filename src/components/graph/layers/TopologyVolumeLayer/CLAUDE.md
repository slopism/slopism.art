# TopologyVolumeLayer

Purpose: render interior topology density ("meat") from `topologyHeat` cells.

## Data input

- Preferred: root `topologyHeat` layer payload (`cells[]` with flux/branchiness/curation).
- Fallback: sampled octree node positions when heat is unavailable.

## Rendering model

- One `THREE.Points` draw call.
- Soft additive particles representing density voxels inside topology.
- Flux controls brightness/size, curation can warm tint, branchiness sharpens highlights.

## Constraints

- Keep bounded point count (`MAX_VOLUME_POINTS`).
- No per-frame CPU rebuild; animate in shader via time uniform.
- Must be independently toggleable from telemetry dock.
