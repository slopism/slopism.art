export interface LayoutLabNode {
  id: string;
  layoutX: number | null;
  layoutY: number | null;
  layoutZ: number | null;
}

export interface LayoutLabEdge {
  id: string;
  parentId: string;
  childId: string;
  creditScore: number;
  voteCount: number;
  netScore: number;
}

export interface LayoutSnapshot {
  generatedAt: string;
  fixedNodeIds: string[];
  nodes: LayoutLabNode[];
  edges: LayoutLabEdge[];
}

export interface LayoutResultNode {
  id: string;
  x: number;
  y: number;
  z: number;
  fixed: boolean;
}

export interface LayoutMetrics {
  nodeCount: number;
  edgeCount: number;
  activeEdgeCount: number;
  axisSpreads: [number, number, number];
  axisImbalance: number;
  coreRatio: number;
  peripheralRatio: number;
  nearestNeighborMedian: number;
  nearestNeighborCv: number;
  activeEdgeMeanLength: number;
  backgroundEdgeMeanLength: number;
  activeEdgeContrast: number;
  score: number;
  referenceScore?: number;
  referenceOverlap?: number;
  renderAspect?: number;
  componentCount?: number;
  largestComponentRatio?: number;
  holeCount?: number;
  matchedReference?: string;
}

export interface LayoutView {
  yaw: number;
  pitch: number;
}

export interface LayoutResult {
  generatedAt: string;
  sourceSnapshot: string;
  fixedNodeIds: string[];
  nodes: LayoutResultNode[];
  edges: LayoutLabEdge[];
  activeEdgeIds: string[];
  metrics: LayoutMetrics;
  view?: LayoutView;
  options: Record<string, string | number | boolean>;
}
