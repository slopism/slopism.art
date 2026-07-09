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

export type GraphTopologyPoint = {
  id: string;
  x: number;
  y: number;
  z: number;
};

export type GraphTopologyBundle = {
  id: string;
  a: number;
  b: number;
  count: number;
  weight: number;
  avgCredit: number;
  path: [
    { x: number; y: number; z: number },
    { x: number; y: number; z: number },
    { x: number; y: number; z: number },
  ];
};

export type GraphTopologyData = {
  version: number;
  bundles: GraphTopologyBundle[];
  scaffoldPoints: GraphTopologyPoint[];
  totalEdgeWeight: number;
};

export type GraphAreaLabel = {
  id: string;
  octant: number;
  label: string;
  x: number;
  y: number;
  z: number;
  nodeCount: number;
  density: number;
};

export type GraphTopologyHeatCell = {
  id: string;
  x: number;
  y: number;
  z: number;
  flux: number;
  branchiness: number;
  curation: number;
};

export type GraphTopologyHeatData = {
  version: number;
  gridSize: number;
  maxFlux: number;
  cellCount: number;
  cells: GraphTopologyHeatCell[];
};

export type OctreeLayerData = {
  nodes?: {
    isLeaf: boolean;
    positions: OctreeCellPosition[];
  };
  topology?: GraphTopologyData;
  areas?: GraphAreaLabel[];
  topologyHeat?: GraphTopologyHeatData;
};
