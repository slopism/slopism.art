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
