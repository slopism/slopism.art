# OctreeSectionPointsLayer

Purpose: render local octree points near the current camera section.

Data source:
- Receives `OctreeCellPosition[]` selected in `GraphPanel` from currently visible octree cells.
- Does not fetch network data directly.

Controls:
- `maxPoints`: cap drawn section points
- `opacity`: alpha of points
- `pointScale`: perspective size multiplier
- `boundaryBoost`: extra size for boundary positions

Notes:
- Uses additive point blending.
- Kept separate from `DetailLayer` so section-debug behavior can be tuned independently.
