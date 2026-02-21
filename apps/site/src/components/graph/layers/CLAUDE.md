# layers/

Per-layer rendering units for the graph system.

## Structure

Each layer lives in:

- `layers/<LayerName>/index.ts`
- `layers/<LayerName>/<LayerName>.ts`
- `layers/<LayerName>/CLAUDE.md`

## Current layers

- `NebulaLayer`: base cloud mass (density + blur + composite)
- `ChainLayer`: selected chain points + path
- `DetailLayer`: near-camera dynamic points
- `PointLabelLayer`: close-range text labels
- `ChainTelemetryLayer`: debug telemetry labels for chain nodes
- `TopologyShellLayer`: debug shell of global topology

## Shared contract (lightweight)

Not all layers implement every method. Prefer optional capability methods over inheritance:

- `dispose()`
- `setVisible(visible)`
- `setScale(extent)`

Avoid creating an abstract base class unless overlap grows meaningfully.
