# TextBillboardLayer

Purpose: reusable text-sprite layer with controls for label count, zoom gating, and visual scale.

## Responsibilities

- Render short or long text near 3D anchors.
- Expose a standard control panel (`max`, `scale`, `offset`, `alpha`, `zMin`, `zMax`, `trim`).
- Keep labels camera-facing and distance-scaled.
- Gate visibility by zoom range.

## Notes

- This layer is instantiated multiple times (different IDs/styles) for chain text and area names.
- Entries should be pre-ranked upstream via `weight` when possible.
