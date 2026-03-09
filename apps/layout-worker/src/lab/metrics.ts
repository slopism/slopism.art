import type { LayoutLabEdge, LayoutMetrics, LayoutResultNode } from "./types.js";

function euclidean(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): number {
  return Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2);
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function stddev(values: number[], avg: number): number {
  if (values.length === 0) return 0;
  const variance = values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length * q)));
  return sorted[index];
}

export function computeLayoutMetrics(
  nodes: LayoutResultNode[],
  edges: LayoutLabEdge[],
  activeEdgeIds: Set<string>,
): LayoutMetrics {
  const xs = nodes.map((node) => node.x);
  const ys = nodes.map((node) => node.y);
  const zs = nodes.map((node) => node.z);
  const cx = mean(xs);
  const cy = mean(ys);
  const cz = mean(zs);

  const spreadX = stddev(xs, cx);
  const spreadY = stddev(ys, cy);
  const spreadZ = stddev(zs, cz);
  const axisSpreads = [spreadX, spreadY, spreadZ].sort((a, b) => b - a) as [number, number, number];
  const axisImbalance = axisSpreads[0] <= 0 ? 0 : (axisSpreads[0] - axisSpreads[2]) / axisSpreads[0];

  const radii = nodes
    .map((node) => euclidean(node.x, node.y, node.z, cx, cy, cz))
    .sort((a, b) => a - b);
  const medianRadius = quantile(radii, 0.5);
  const p90Radius = quantile(radii, 0.9);
  const coreCutoff = medianRadius * 0.7;
  const peripheralCutoff = p90Radius * 0.9;
  const coreRatio = radii.length === 0 ? 0 : radii.filter((radius) => radius <= coreCutoff).length / radii.length;
  const peripheralRatio = radii.length === 0
    ? 0
    : radii.filter((radius) => radius >= peripheralCutoff).length / radii.length;

  const nearestDistances: number[] = [];
  for (let i = 0; i < nodes.length; i++) {
    let best = Number.POSITIVE_INFINITY;
    for (let j = 0; j < nodes.length; j++) {
      if (i === j) continue;
      const distance = euclidean(
        nodes[i].x,
        nodes[i].y,
        nodes[i].z,
        nodes[j].x,
        nodes[j].y,
        nodes[j].z,
      );
      if (distance < best) {
        best = distance;
      }
    }
    if (Number.isFinite(best)) {
      nearestDistances.push(best);
    }
  }
  nearestDistances.sort((a, b) => a - b);
  const nnMedian = quantile(nearestDistances, 0.5);
  const nnMean = mean(nearestDistances);
  const nnCv = nnMean <= 0 ? 0 : stddev(nearestDistances, nnMean) / nnMean;

  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const activeLengths: number[] = [];
  const backgroundLengths: number[] = [];
  for (const edge of edges) {
    const source = nodeMap.get(edge.parentId);
    const target = nodeMap.get(edge.childId);
    if (!source || !target) continue;
    const distance = euclidean(source.x, source.y, source.z, target.x, target.y, target.z);
    if (activeEdgeIds.has(edge.id)) {
      activeLengths.push(distance);
    } else {
      backgroundLengths.push(distance);
    }
  }
  const activeEdgeMeanLength = mean(activeLengths);
  const backgroundEdgeMeanLength = mean(backgroundLengths);
  const activeEdgeContrast = backgroundEdgeMeanLength <= 0
    ? 0
    : activeEdgeMeanLength / backgroundEdgeMeanLength;

  const score = (axisImbalance * 3)
    + (peripheralRatio * 2.5)
    + (nnCv * 1.5)
    - (coreRatio * 2)
    + (1 - Math.min(activeEdgeContrast, 2));

  return {
    nodeCount: nodes.length,
    edgeCount: edges.length,
    activeEdgeCount: activeEdgeIds.size,
    axisSpreads,
    axisImbalance,
    coreRatio,
    peripheralRatio,
    nearestNeighborMedian: nnMedian,
    nearestNeighborCv: nnCv,
    activeEdgeMeanLength,
    backgroundEdgeMeanLength,
    activeEdgeContrast,
    score,
  };
}
