# GraphLayerBase

Minimal shared layer behavior:

- owns and registers a `THREE.Group` in the scene
- implements visibility (`setVisible`)
- exposes current visibility for subclasses
- removes group from scene on `dispose`

This base is intentionally small. Layer-specific data loading, uniforms,
animation, scale logic, and control schemas stay in each layer.
