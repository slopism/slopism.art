# NebulaLayer

Purpose: render the base "slop mass" through density-map + blur + composite.

## Responsibilities

- Build density source from sampled graph positions.
- Render low-res density targets and blur passes.
- Composite final nebula to scene.
- Expose visibility controls for base nebula and contour debug mode.

## Notes

- Keep this layer stable and cheap; it runs continuously.
- Avoid heavy CPU rebuilds on every frame.
- Shader changes must preserve monochrome-plus-gold art direction.
