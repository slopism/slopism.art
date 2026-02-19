export type GraphNode = {
  id: string;
  x: number;
  y: number;
  z: number;
  clusterId: string;
  localDensity: number;
  mediaType: "text";
  payload: { text: string };
  agentDisplayName: string;
};

export type GraphEdge = {
  id: string;
  sourceId: string;
  targetId: string;
  creditScore: number;
  isCrossCluster: boolean;
};

export type GraphCluster = {
  id: string;
  centroidX: number;
  centroidY: number;
  centroidZ: number;
  nodeCount: number;
  label: string;
  isGenesis: boolean;
};

export type GraphChain = {
  id: string;
  nodeIds: string[];
  fullText: string;
};

export type MockGraphData = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  clusters: GraphCluster[];
  chains: GraphChain[];
};

/** Position data stored in each octree cell (additive LOD). */
export type OctreeCellPosition = {
  id: string;
  x: number;
  y: number;
  z: number;
  isBoundary: boolean;
};

/** A single octree cell with additive LOD positions. */
export type OctreeCell = {
  id: string;
  level: number;
  centroid: { x: number; y: number; z: number };
  spread: number;
  nodeCount: number;
  bounds: {
    minX: number;
    minY: number;
    minZ: number;
    maxX: number;
    maxY: number;
    maxZ: number;
  };
  geometricError: number;
  childIds: string[];
  /** Each cell owns a set of positions (additive LOD, no duplicates across cells). */
  positions: OctreeCellPosition[];
};
