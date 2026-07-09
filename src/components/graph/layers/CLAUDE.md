# layers/

Per-layer rendering units for the graph system.

## Non-negotiable structure rules

1. Every render layer must live in its own folder under `layers/`.
2. No layer implementation files are allowed directly under `layers/` root.
3. Root-level files allowed in `layers/` are only:
- `layers/index.ts`
- `layers/CLAUDE.md`
4. Every layer folder must contain:
- `layers/<LayerName>/<LayerName>.ts`
- `layers/<LayerName>/index.ts`
- `layers/<LayerName>/CLAUDE.md`
5. `layers/<LayerName>/index.ts` must only re-export that layer:
- `export { <LayerName> } from "./<LayerName>";`
6. `layers/index.ts` is the only aggregator that re-exports all layers.

## Current layers

- `NebulaLayer`: base cloud mass (density + blur + composite)
- `ChainLayer`: selected chain points + path
- `DetailLayer`: near-camera dynamic points
- `PointLabelLayer`: close-range text labels
- `ChainTelemetryLayer`: debug telemetry labels for chain nodes
- `TopologyShellLayer`: debug shell of global topology
- `TopologyTextureLayer`: alternate topology layer for texture/look experiments
- `TopologyVolumeLayer`: interior volume rendering from topology heat cells
- `TopologyVolumeDissolveLayer`: chain-integrated dissolve variant of volumetric topology
- `TopologyVolumeCutLayer`: chain cutaway volume with carved cavity and cut-wall shading
- `ChainCutawayMaskLayer`: depth-only tunnel mask around the active chain
- `ChainSubstitutionLayer`: strict/adjacent chain-neighbor candidate nodes
- `OctreeSectionPointsLayer`: local octree points for close-section inspection
- `OctreeSectionEdgesLayer`: local graph edges for close-section inspection
- `StellarNodesLayer`: constellation-style cyan star node field
- `StellarLinksLayer`: constellation-style branch/link web layer
- `TextBillboardLayer`: reusable controlled text labels for chain/area overlays

## Shared contract (lightweight)

Not all layers implement every method. Prefer optional capability methods over inheritance:

- `dispose()`
- `setVisible(visible)`
- `setScale(extent)`

Avoid creating an abstract base class unless overlap grows meaningfully.

## Change workflow for new layers

1. Create `layers/<LayerName>/`.
2. Copy/adapt from nearest existing layer inside that folder.
3. Add/adjust `layers/<LayerName>/CLAUDE.md`.
4. Export from `layers/<LayerName>/index.ts`.
5. Add export in `layers/index.ts`.
6. Wire in `GraphRenderer` and graph debug toggles only after structure is in place.
