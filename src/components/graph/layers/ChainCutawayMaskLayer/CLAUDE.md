# ChainCutawayMaskLayer

Purpose: depth-only cutaway mask around chain segments.

## Behavior

- Builds cylinders along ordered chain positions.
- Writes depth before topology volume renders, so the volume is carved around the chain path.
- Optional debug mode shows mask geometry.

## Notes

- This layer is experimental and should not mutate existing topology layers.
- Keep geometry lightweight: one mesh per chain segment.
