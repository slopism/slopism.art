# TopologyVolumeDissolveLayer

Experimental volumetric layer that dissolves around the active chain path.

- It does not replace or mutate `TopologyVolumeLayer`.
- Dissolve is shader-based and chain-aware (segment distance field in local volume space).
- Designed to blend chain points/edges into the volume body without hard clipping windows.
