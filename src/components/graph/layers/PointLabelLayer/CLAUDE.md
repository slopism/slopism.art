# PointLabelLayer

Purpose: close-range text labels near focus nodes.

## Responsibilities

- Build canvas-based sprite labels for node/cluster text.
- Keep labels camera-facing with distance-aware scaling and offsets.
- Limit label count for readability.
- Respect visibility toggle (`labels` switch).

## Notes

- Node labels are small and multiline by design.
- Cluster labels can be larger and use a different style.
