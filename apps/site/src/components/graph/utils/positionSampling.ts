import type { OctreeCell, OctreeCellPosition } from "../types";

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function sampleStablePositions(
  cellId: string,
  positions: OctreeCellPosition[],
  count: number,
): OctreeCellPosition[] {
  if (positions.length <= count) return positions;
  return positions
    .map((p) => ({ p, key: hashId(`${cellId}:${p.id}`) }))
    .sort((a, b) => a.key - b.key)
    .slice(0, count)
    .map((entry) => entry.p);
}

export function sampleCoverageByCells(
  cells: OctreeCell[],
  maxCount: number,
): OctreeCellPosition[] {
  const populated = cells.filter((cell) => cell.positions.length > 0);
  if (populated.length === 0 || maxCount <= 0) return [];

  let totalPositions = 0;
  for (const cell of populated) totalPositions += cell.positions.length;
  if (totalPositions <= maxCount) {
    const all: OctreeCellPosition[] = [];
    for (const cell of populated) all.push(...cell.positions);
    return all;
  }

  const limitedCells = populated.length > maxCount
    ? [...populated].sort((a, b) => b.nodeCount - a.nodeCount).slice(0, maxCount)
    : populated;

  const allocations = new Map<string, number>();
  let allocated = 0;
  for (const cell of limitedCells) {
    allocations.set(cell.id, 1);
    allocated += 1;
  }

  const remaining = Math.max(0, maxCount - allocated);
  if (remaining > 0) {
    let weightSum = 0;
    const weights = new Map<string, number>();
    for (const cell of limitedCells) {
      const w = Math.sqrt(Math.max(1, cell.nodeCount));
      weights.set(cell.id, w);
      weightSum += w;
    }

    for (const cell of limitedCells) {
      const weight = weights.get(cell.id) ?? 1;
      const extra = Math.floor((remaining * weight) / Math.max(weightSum, 1));
      const current = allocations.get(cell.id) ?? 0;
      allocations.set(cell.id, Math.min(cell.positions.length, current + extra));
    }

    let used = 0;
    for (const cell of limitedCells) used += allocations.get(cell.id) ?? 0;
    let leftover = Math.max(0, maxCount - used);
    if (leftover > 0) {
      const byPriority = [...limitedCells].sort((a, b) => b.nodeCount - a.nodeCount);
      let guard = 0;
      while (leftover > 0 && guard < maxCount * 4) {
        const cell = byPriority[guard % byPriority.length];
        const current = allocations.get(cell.id) ?? 0;
        if (current < cell.positions.length) {
          allocations.set(cell.id, current + 1);
          leftover -= 1;
        }
        guard += 1;
      }
    }
  }

  const sampled: OctreeCellPosition[] = [];
  for (const cell of limitedCells) {
    const count = allocations.get(cell.id) ?? 0;
    if (count <= 0) continue;
    sampled.push(...sampleStablePositions(cell.id, cell.positions, count));
  }
  return sampled;
}
