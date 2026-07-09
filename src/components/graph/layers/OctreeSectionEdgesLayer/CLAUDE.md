# OctreeSectionEdgesLayer

Purpose: render local graph edges for the current octree section.

Data source:
- Receives pre-resolved line segments from `GraphPanel`.
- `GraphPanel` queries `/api/v1/graph/edges` with section node IDs and maps them to segment endpoints.

Controls:
- `maxEdges`: cap rendered local edges
- `opacity`: line alpha
- `minCredit`: minimum edge creditScore
- `lengthMul`: maximum allowed segment length multiplier

Notes:
- Separate from point layer so points/edges can be tuned independently.
- Filters long edges by default to avoid section spaghetti.
