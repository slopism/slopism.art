# TopologyShellLayer

Purpose: debug-only 3D "blanket" shell of global topology and bundle connectivity.

## What it does

- Builds a low-res implicit field from sampled points plus inferred local connections.
- Extracts one triangulated surface (marching cubes) that wraps nodes and bundles.
- Renders semi-transparent shell to inspect global shape and connectivity blankets.
- Controlled by the `contour` layer toggle in the graph telemetry dock.

## Performance constraints

- Must remain cheap enough for mobile/debug sessions.
- Keep sample budget/resolution capped and avoid per-frame rebuilds.
- Rebuild only when topology source positions change, not every animation frame.

## Tuning knobs

- `MAX_SOURCE_POINTS`: more points = tighter blanket, higher rebuild cost.
- `FIELD_RESOLUTION`: higher = more detail, much higher CPU/GPU cost.
- `MAX_NEIGHBORS` / edge distance gate: more connections = thicker blanket bridges.
- Material `opacity` and `renderOrder`: shell readability versus chain/nebula.

## Non-goals

- Not exact graph-edge topology (connections are inferred from spatial proximity).
- Not for production visual style; this is diagnostic geometry.
