# DetailLayer

Purpose: camera-near detail points that fade in when zooming close.

## Responsibilities

- Maintain preallocated point buffers for dynamic detail rendering.
- Update near-camera subset on a throttled cadence.
- Animate point age for soft fade-in.
- Respect visibility toggle (`detail` switch).

## Notes

- This layer is additive context, not primary signal.
- Keep updates bounded and avoid expensive full-array churn.
