# TopologyTextureLayer

Purpose: alternate topology rendering that keeps the same generated shell
geometry but shades it with object-space noise instead of a wire/network look.

## Contract

- `buildFromTopology(topology, areas)`
- `buildFromPositions(positions)`
- `setVisible(visible)`
- `animate(delta)`
- `dispose()`

## Visual model

- Geometry source: same marching-cubes seed field used for topology shell.
- Surface style: shader-only textured blanket (no wireframe overlay).
- Noise frame: world/object-space FBM so the texture is isotropic to camera
  movement and does not slide with screen-space transforms.

## Rules

- Keep this layer independent from `TopologyShellLayer`.
- Never modify contour debugging behavior while iterating this layer.
- Keep shader cheap: small octave count, no heavy loops, mobile-safe.
