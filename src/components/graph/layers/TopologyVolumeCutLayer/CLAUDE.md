# TopologyVolumeCutLayer

Purpose:
- Render a carved volumetric topology where the active chain is revealed through a geometric cut.

Inputs:
- Topology heat cells or fallback sampled positions.
- Active chain path in world space.
- Camera pose each frame.

Outputs:
- Opaque volumetric pass with cut cavity + cut-wall shading.
- Selection settings for wall-constrained node/edge sampling.

Notes:
- Keep shader behavior deterministic and bounded; avoid per-frame allocations.
- Preserve compatibility with the shared volume lighting/tuning controls.
