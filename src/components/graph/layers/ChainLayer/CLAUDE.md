# ChainLayer

Purpose: render the currently selected chain as gold points and lines.

## Responsibilities

- Draw chain node highlights.
- Draw chain path segment line.
- Respect scale updates from graph extent.
- Respect visibility toggle (`chain` layer switch).

## Notes

- Keep this layer visually dominant over nebula/detail.
- Keep draw-call count minimal (one points object, one line object).
