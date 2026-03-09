import { prisma } from "../plugins/db.js";
import type { OctreeCell } from "../octree/build.js";
import type {
  RootTopologyArea,
  RootTopologyPayload,
} from "../octree/topology.js";
import type { RootTopologyHeatPayload } from "../octree/topologyHeat.js";
import { z } from "zod";

/**
 * Write octree cells to the OctreeNode table.
 * Clears existing rows and writes the full tree.
 */
export async function writeOctreeNodes(root: OctreeCell): Promise<void> {
  const rows: OctreeNodeRow[] = [];
  flattenTree(root, null, rows, null);

  if (rows.length === 0) return;

  await replaceAllOctreeRows(rows);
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
  areaLabelMeta?: RootAreaLabelMeta | null;
};

export type RootAreaLabelMeta = {
  signature?: string;
  selectedIds?: string[];
  updatedAt?: string;
};

const rootAreasSchema = z.object({
  areas: z.array(
    z.object({
      id: z.string(),
      octant: z.number(),
      label: z.string(),
      x: z.number(),
      y: z.number(),
      z: z.number(),
      nodeCount: z.number(),
      density: z.number(),
    }),
  ),
});

const rootAreaLabelMetaSchema = z.object({
  areaLabelMeta: z.object({
    signature: z.string().optional(),
    selectedIds: z.array(z.string()).optional(),
    updatedAt: z.string().optional(),
  }).optional(),
});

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
      ...(rootLayers.areaLabelMeta
        ? { areaLabelMeta: rootLayers.areaLabelMeta }
        : {}),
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
  const hydratedRootLayers = await hydrateRootAreaState(rootLayers);
  const rows: OctreeNodeRow[] = [];
  flattenTree(root, null, rows, hydratedRootLayers);

  if (rows.length === 0) return;

  await replaceAllOctreeRows(rows);
}

export async function readRootAreas(): Promise<RootTopologyArea[]> {
  const root = await prisma.octreeNode.findFirst({
    where: { level: 0 },
    select: { data: true },
  });
  if (!root) return [];

  const parsed = rootAreasSchema.safeParse(root.data);
  if (!parsed.success) {
    return [];
  }
  return parsed.data.areas;
}

export async function readRootAreaLabelMeta(): Promise<RootAreaLabelMeta | null> {
  const root = await prisma.octreeNode.findFirst({
    where: { level: 0 },
    select: { data: true },
  });
  if (!root) return null;

  const parsed = rootAreaLabelMetaSchema.safeParse(root.data);
  if (!parsed.success) {
    return null;
  }
  return parsed.data.areaLabelMeta ?? null;
}

export async function writeRootAreaLabels(
  labels: Map<string, string>,
  options?: {
    replaceAll?: boolean;
    meta?: RootAreaLabelMeta | null;
  },
): Promise<number> {
  if (labels.size === 0 && !options?.meta) return 0;

  const root = await prisma.octreeNode.findFirst({
    where: { level: 0 },
    select: {
      id: true,
      data: true,
    },
  });
  if (!root || !root.data || typeof root.data !== "object" || Array.isArray(root.data)) {
    return 0;
  }

  const parsed = rootAreasSchema.safeParse(root.data);
  if (!parsed.success) {
    return 0;
  }

  const currentData = root.data as Record<string, unknown>;
  const areas = parsed.data.areas.map((area) => ({
    ...area,
    label: labels.has(area.id)
      ? labels.get(area.id) ?? ""
      : (options?.replaceAll ? "" : area.label),
  }));

  await prisma.octreeNode.update({
    where: { id: root.id },
    data: {
      data: {
        ...currentData,
        areas,
        ...(options?.meta ? { areaLabelMeta: options.meta } : {}),
      },
    },
  });

  return labels.size;
}

async function hydrateRootAreaState(rootLayers: RootLayers): Promise<RootLayers> {
  const root = await prisma.octreeNode.findFirst({
    where: { level: 0 },
    select: { data: true },
  });
  if (!root) return rootLayers;

  const parsedAreas = rootAreasSchema.safeParse(root.data);
  const parsedMeta = rootAreaLabelMetaSchema.safeParse(root.data);
  const existingLabels = new Map(
    parsedAreas.success
      ? parsedAreas.data.areas
          .filter((area) => area.label.trim().length > 0)
          .map((area) => [area.id, area.label] as const)
      : [],
  );

  return {
    ...rootLayers,
    areas: rootLayers.areas.map((area) => ({
      ...area,
      label: existingLabels.get(area.id) ?? area.label,
    })),
    areaLabelMeta: rootLayers.areaLabelMeta ?? (parsedMeta.success ? parsedMeta.data.areaLabelMeta ?? null : null),
  };
}

function assertUniqueRowIds(rows: OctreeNodeRow[]): void {
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.id)) {
      throw new Error(`Duplicate octree row id generated: ${row.id}`);
    }
    seen.add(row.id);
  }
}

async function replaceAllOctreeRows(rows: OctreeNodeRow[]): Promise<void> {
  assertUniqueRowIds(rows);

  await prisma.$transaction(async (tx) => {
    // Serialize full-octree rewrites so one-shot simulation and the long-lived
    // worker cannot interleave delete/create cycles on the same deterministic IDs.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(918273645)`;
    await tx.octreeNode.deleteMany();
    await tx.octreeNode.createMany({ data: rows });
  });
}
