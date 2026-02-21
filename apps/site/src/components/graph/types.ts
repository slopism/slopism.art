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
