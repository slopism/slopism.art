# TopologyShellLayer

Purpose: debug-only 3D shell of the global graph topology.

## What it does

- Builds multiple lightweight triangle shells from sampled graph positions:
  - one faint global shell
  - several branch shells from clustered point groups
- Renders as transparent wireframe so you can inspect envelope + major branches.
- Controlled by the `contour` layer toggle in the graph telemetry dock.

## Performance constraints

- Must remain cheap enough for mobile/debug sessions.
- Keep sample budget capped and avoid per-frame rebuilds.
- Rebuild only when topology source positions change, not every animation frame.

## Tuning knobs

- `MAX_SAMPLE_POINTS`: more points = tighter shell, higher CPU build cost.
- `MAX_BRANCH_HULLS`: more cluster shells = more branch detail, higher build/render cost.
- Material `opacity` and `renderOrder`: readability of shell versus chain/nebula.

## Non-goals

- Not a true concave/alpha-shape surface.
- Not for production visual style; this is diagnostic geometry.
