import type { GraphFocusWindow } from "@/components/graph/GraphRenderer";

const MIN_FOCUS_WINDOW_WIDTH = 0.24;
const MIN_FOCUS_WINDOW_HEIGHT = 0.2;

export const FULL_FOCUS_WINDOW: GraphFocusWindow = {
  x0: 0,
  y0: 0,
  x1: 1,
  y1: 1,
};

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function focusWindowArea(window: GraphFocusWindow): number {
  return Math.max(0, window.x1 - window.x0) * Math.max(0, window.y1 - window.y0);
}

export function windowsMatch(a: GraphFocusWindow, b: GraphFocusWindow): boolean {
  return (
    Math.abs(a.x0 - b.x0) < 0.001 &&
    Math.abs(a.y0 - b.y0) < 0.001 &&
    Math.abs(a.x1 - b.x1) < 0.001 &&
    Math.abs(a.y1 - b.y1) < 0.001
  );
}

export function computeFocusWindow(
  viewportRect: DOMRectReadOnly,
  occluderRect: DOMRectReadOnly,
): GraphFocusWindow {
  const viewportWidth = viewportRect.width;
  const viewportHeight = viewportRect.height;
  if (viewportWidth <= 1 || viewportHeight <= 1) {
    return FULL_FOCUS_WINDOW;
  }

  const overlapLeft = Math.max(viewportRect.left, occluderRect.left);
  const overlapRight = Math.min(viewportRect.right, occluderRect.right);
  const overlapTop = Math.max(viewportRect.top, occluderRect.top);
  const overlapBottom = Math.min(viewportRect.bottom, occluderRect.bottom);

  if (overlapRight <= overlapLeft || overlapBottom <= overlapTop) {
    return FULL_FOCUS_WINDOW;
  }

  const left = clamp01((overlapLeft - viewportRect.left) / viewportWidth);
  const right = clamp01((overlapRight - viewportRect.left) / viewportWidth);
  const top = clamp01((overlapTop - viewportRect.top) / viewportHeight);
  const bottom = clamp01((overlapBottom - viewportRect.top) / viewportHeight);

  const candidates: GraphFocusWindow[] = [
    { x0: 0, y0: 0, x1: left, y1: 1 },
    { x0: right, y0: 0, x1: 1, y1: 1 },
    { x0: 0, y0: 0, x1: 1, y1: top },
    { x0: 0, y0: bottom, x1: 1, y1: 1 },
  ].filter((candidate) => (
    candidate.x1 - candidate.x0 >= MIN_FOCUS_WINDOW_WIDTH &&
    candidate.y1 - candidate.y0 >= MIN_FOCUS_WINDOW_HEIGHT
  ));

  if (candidates.length === 0) {
    return FULL_FOCUS_WINDOW;
  }

  let best = candidates[0];
  let bestArea = focusWindowArea(best);
  for (let i = 1; i < candidates.length; i += 1) {
    const area = focusWindowArea(candidates[i]);
    if (area > bestArea) {
      best = candidates[i];
      bestArea = area;
    }
  }
  return best;
}
