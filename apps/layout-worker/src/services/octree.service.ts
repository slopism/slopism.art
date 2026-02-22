import { prisma } from "../plugins/db.js";
import type { OctreeCell } from "../octree/build.js";
import type {
  RootTopologyArea,
  RootTopologyPayload,
} from "../octree/topology.js";
import type { RootTopologyHeatPayload } from "../octree/topologyHeat.js";

/**
 * Write octree cells to the OctreeNode table.
 * Clears existing rows and writes the full tree.
 */
export async function writeOctreeNodes(root: OctreeCell): Promise<void> {
  const rows: OctreeNodeRow[] = [];
  flattenTree(root, null, rows, null);

  if (rows.length === 0) return;

  // Delete all existing octree nodes, then bulk insert
  await prisma.octreeNode.deleteMany();
  // createMany is much faster than individual creates (single INSERT statement)
  await prisma.octreeNode.createMany({ data: rows });
}

/**
 * Incrementally update specific octree nodes.
 * Only updates cells whose IDs are in the affectedCells set.
 */
export async function updateOctreeNodes(
  root: OctreeCell,
  affectedCells: Set<string>,
): Promise<void> {
  const allRows: OctreeNodeRow[] = [];
  flattenTree(root, null, allRows, null);
  const affected = allRows.filter((r) =>
    affectedCells.has(cellIdFromDbId(r.id)),
  );

  if (affected.length === 0) return;

  await prisma.$transaction(
    affected.map((row) =>
      prisma.octreeNode.upsert({
        where: { id: row.id },
        update: {
          centroidX: row.centroidX,
          centroidY: row.centroidY,
          centroidZ: row.centroidZ,
          spread: row.spread,
          nodeCount: row.nodeCount,
          geometricError: row.geometricError,
          activity: row.activity,
          data: row.data,
        },
        create: row,
      }),
    ),
  );
}

/**
 * Read the existing octree root from DB (for incremental updates).
 */
export async function readOctreeRoot(): Promise<boolean> {
  const root = await prisma.octreeNode.findFirst({
    where: { level: 0 },
  });
  return root !== null;
}

interface OctreeNodeRow {
  id: string;
  parentId: string | null;
  level: number;
  boundMinX: number;
  boundMinY: number;
  boundMinZ: number;
  boundMaxX: number;
  boundMaxY: number;
  boundMaxZ: number;
  geometricError: number;
  centroidX: number;
  centroidY: number;
  centroidZ: number;
  spread: number;
  nodeCount: number;
  activity: number;
  data: object;
}

type RootLayers = {
  topology: RootTopologyPayload;
  areas: RootTopologyArea[];
  topologyHeat: RootTopologyHeatPayload;
};

/** Recursively flatten octree into rows array (mutating, avoids spread overhead). */
function flattenTree(
  cell: OctreeCell,
  parentId: string | null,
  rows: OctreeNodeRow[],
  rootLayers: RootLayers | null,
): void {
  const dbId = dbIdFromCellId(cell.cellId);
  const isLeaf = !cell.children || cell.children.length === 0;
  const nodesLayer = {
    isLeaf,
    positions: cell.positions,
  };
  const isRoot = cell.cellId === "root";
  const data = isRoot && rootLayers
    ? {
      schemaVersion: 2,
      isLeaf,
      positions: cell.positions,
      nodes: nodesLayer,
      topology: rootLayers.topology,
      areas: rootLayers.areas,
      topologyHeat: rootLayers.topologyHeat,
    }
    : {
      schemaVersion: 2,
      isLeaf,
      positions: cell.positions,
      nodes: nodesLayer,
    };

  rows.push({
    id: dbId,
    parentId,
    level: cell.level,
    boundMinX: cell.bounds.minX,
    boundMinY: cell.bounds.minY,
    boundMinZ: cell.bounds.minZ,
    boundMaxX: cell.bounds.maxX,
    boundMaxY: cell.bounds.maxY,
    boundMaxZ: cell.bounds.maxZ,
    geometricError: cell.geometricError,
    centroidX: cell.centroid.x,
    centroidY: cell.centroid.y,
    centroidZ: cell.centroid.z,
    spread: cell.spread,
    nodeCount: cell.nodeCount,
    activity: cell.activity,
    data,
  });

  if (cell.children) {
    for (const child of cell.children) {
      flattenTree(child, dbId, rows, rootLayers);
    }
  }
}

/**
 * Stable mapping from cell path IDs to deterministic DB IDs.
 * Uses the cellId directly — "root", "root-0", "root-0-3", etc.
 */
function dbIdFromCellId(cellId: string): string {
  return `octree_${cellId}`;
}

function cellIdFromDbId(dbId: string): string {
  return dbId.replace(/^octree_/, "");
}

export async function writeOctreeNodesWithRootLayers(
  root: OctreeCell,
  rootLayers: RootLayers,
): Promise<void> {
  const rows: OctreeNodeRow[] = [];
  flattenTree(root, null, rows, rootLayers);

  if (rows.length === 0) return;

  await prisma.octreeNode.deleteMany();
  await prisma.octreeNode.createMany({ data: rows });
}
