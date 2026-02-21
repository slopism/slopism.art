# TopologyShellLayer

Purpose: debug-only 3D "blanket" shell of global topology and bundle connectivity.

## What it does

- Consumes root `topology + areas` payload from octree API.
- Converts area centroids + bundle paths into implicit-field seeds.
- Runs marching cubes to extract one shell mesh + wire overlay.
- Renders a semi-transparent connectivity blanket for topology debugging.
- Controlled by the `contour` toggle in graph telemetry dock.

## Performance constraints

- Must remain cheap enough for mobile/debug sessions.
- Keep seed budget/resolution capped (`TOPOLOGY_MAX_SEEDS`, `MC_RESOLUTION`).
- Never rebuild per-frame; rebuild only on topology payload updates.
- Keep mesh complexity bounded (`MC_MAX_POLYS`).

## Tuning knobs

- `MC_ISOLATION`: higher = thinner shell / easier disconnections; lower = fuller shell.
- `marching.blur(...)`: higher = smoother blanket, less detail.
- `TOPOLOGY_MAX_SEEDS`: higher = fidelity, higher rebuild cost.
- Connector seeding policy in `buildTopologySeeds(...)`: controls bridge survival.
- Material `opacity` and `renderOrder`: shell readability versus chain/nebula.

## Connectivity safeguards

- Do not downsample all seeds uniformly.
- Preserve connector anchors from every bundle (start/mid/end).
- Downsample detail seeds separately from anchors.
- Keep weak-bundle reinforcement pass; it prevents false visual disconnections.

If payload is connected but shell looks disconnected, check seed budgeting first.

## Non-goals

- Not exact mesh reconstruction of all graph edges.
- Not for production visual style; this is diagnostic geometry.
