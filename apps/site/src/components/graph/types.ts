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

/** A single octree cell rendered as a cloud region. */
export type OctreeCell = {
  id: string;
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
  data: unknown;
};
