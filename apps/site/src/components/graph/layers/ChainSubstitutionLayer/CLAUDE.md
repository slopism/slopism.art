# ChainSubstitutionLayer

Purpose: render candidate nodes that can replace or neighbor chain nodes.

## Behavior

- `strict` candidates: expected swap-valid alternatives.
- `adjacent` candidates: connected to the chain but less strict.
- Renders additive points and optional link segments to anchor chain nodes.

## Notes

- Inputs must come from real DB connectivity; do not synthesize candidates.
- Keep candidate count bounded for mobile performance.
