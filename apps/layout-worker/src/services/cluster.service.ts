import { prisma } from "../plugins/db.js";
import type { ShapeDescriptor } from "../clustering/descriptors.js";

export interface ClusterAssignment {
  nodeId: string;
  clusterId: number;
}

export interface ClusterData {
  clusterId: number;
  centroidX: number;
  centroidY: number;
  centroidZ: number;
  nodeCount: number;
  avgCreditScore: number;
  descriptor: ShapeDescriptor;
}

/**
 * Write cluster assignments to Node.clusterId.
 * Creates Cluster rows if they don't exist, updates if they do.
 */
export async function writeClusterAssignments(
  assignments: ClusterAssignment[],
  clusters: ClusterData[],
): Promise<Map<number, string>> {
  // Map from numeric clusterId to DB Cluster.id (cuid)
  const clusterIdMap = new Map<number, string>();

  // Batch-fetch candidate existing clusters in one query
  const existingClusters = await prisma.cluster.findMany({
    select: { id: true, centroidX: true, centroidY: true, centroidZ: true },
  });

  // Match each cluster to an existing row by proximity
  const toUpdate: Array<{ dbId: string; cluster: ClusterData }> = [];
  const toCreate: ClusterData[] = [];

  for (const cluster of clusters) {
    const match = existingClusters.find(
      (e) =>
        Math.abs(e.centroidX - cluster.centroidX) < 0.001 &&
        Math.abs(e.centroidY - cluster.centroidY) < 0.001 &&
        Math.abs(e.centroidZ - cluster.centroidZ) < 0.001,
    );
    if (match) {
      toUpdate.push({ dbId: match.id, cluster });
      clusterIdMap.set(cluster.clusterId, match.id);
    } else {
      toCreate.push(cluster);
    }
  }

  // Batch upsert in a single transaction
  const ops = toUpdate.map(({ dbId, cluster }) =>
    prisma.cluster.update({
      where: { id: dbId },
      data: {
        centroidX: cluster.centroidX,
        centroidY: cluster.centroidY,
        centroidZ: cluster.centroidZ,
        nodeCount: cluster.nodeCount,
        avgCreditScore: cluster.avgCreditScore,
        pcaAxes: cluster.descriptor.axes,
        pcaSpreads: cluster.descriptor.spreads,
      },
    }),
  );

  const createOps = toCreate.map((cluster) =>
    prisma.cluster.create({
      data: {
        centroidX: cluster.centroidX,
        centroidY: cluster.centroidY,
        centroidZ: cluster.centroidZ,
        nodeCount: cluster.nodeCount,
        avgCreditScore: cluster.avgCreditScore,
        pcaAxes: cluster.descriptor.axes,
        pcaSpreads: cluster.descriptor.spreads,
      },
    }),
  );

  const results = await prisma.$transaction([...ops, ...createOps]);

  // Map newly created clusters
  for (let i = 0; i < toCreate.length; i++) {
    const created = results[toUpdate.length + i];
    clusterIdMap.set(toCreate[i].clusterId, created.id);
  }

  // Batch update node clusterId assignments
  const updatesByCluster = new Map<string, string[]>();

  for (const { nodeId, clusterId } of assignments) {
    if (clusterId === -1) continue; // noise — no cluster
    const dbClusterId = clusterIdMap.get(clusterId);
    if (!dbClusterId) continue;

    const nodes = updatesByCluster.get(dbClusterId) ?? [];
    nodes.push(nodeId);
    updatesByCluster.set(dbClusterId, nodes);
  }

  await prisma.$transaction(
    [...updatesByCluster.entries()].map(([dbClusterId, nodeIds]) =>
      prisma.node.updateMany({
        where: { id: { in: nodeIds } },
        data: { clusterId: dbClusterId },
      }),
    ),
  );

  return clusterIdMap;
}

export async function clearClusterAssignmentsAndRows(): Promise<void> {
  await prisma.$transaction([
    prisma.node.updateMany({
      where: {
        clusterId: { not: null },
      },
      data: {
        clusterId: null,
      },
    }),
    prisma.cluster.deleteMany(),
  ]);
}

/**
 * Fetch recently settled nodes (layoutUpdatedAt set within the given window).
 */
export async function fetchSettledNodes(
  since: Date,
  limit: number,
): Promise<{ id: string; x: number; y: number; z: number; updatedAt: Date }[]> {
  const rows = await prisma.node.findMany({
    where: {
      prunedAt: null,
      layoutUpdatedAt: { gte: since },
      layoutX: { not: null },
      layoutY: { not: null },
      layoutZ: { not: null },
    },
    take: limit,
    orderBy: [
      { layoutUpdatedAt: "asc" },
      { id: "asc" },
    ],
    select: {
      id: true,
      layoutX: true,
      layoutY: true,
      layoutZ: true,
      layoutUpdatedAt: true,
    },
  });

  return rows.map((r) => ({
    id: r.id,
    x: r.layoutX!,
    y: r.layoutY!,
    z: r.layoutZ!,
    updatedAt: r.layoutUpdatedAt!,
  }));
}

/** Count settled nodes since a given watermark. */
export async function countSettledNodes(since: Date): Promise<number> {
  return prisma.node.count({
    where: {
      prunedAt: null,
      layoutUpdatedAt: { gte: since },
      layoutX: { not: null },
      layoutY: { not: null },
      layoutZ: { not: null },
    },
  });
}

/**
 * Fetch all positioned nodes (for full octree rebuild).
 */
export async function fetchAllPositionedNodes(): Promise<
  {
    id: string;
    x: number;
    y: number;
    z: number;
    clusterId: string | null;
    clusterLabel: string | null;
  }[]
> {
  const rows = await prisma.node.findMany({
    where: {
      prunedAt: null,
      layoutX: { not: null },
      layoutY: { not: null },
      layoutZ: { not: null },
    },
    select: {
      id: true,
      layoutX: true,
      layoutY: true,
      layoutZ: true,
      clusterId: true,
      cluster: {
        select: {
          label: true,
        },
      },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    x: r.layoutX!,
    y: r.layoutY!,
    z: r.layoutZ!,
    clusterId: r.clusterId,
    clusterLabel: r.cluster?.label ?? null,
  }));
}

/**
 * Fetch edges whose endpoints both have positions.
 */
export async function fetchAllPositionedEdges(): Promise<
  { parentId: string; childId: string; creditScore: number }[]
> {
  const rows = await prisma.edge.findMany({
    where: {
      parent: {
        prunedAt: null,
        layoutX: { not: null },
        layoutY: { not: null },
        layoutZ: { not: null },
      },
      child: {
        prunedAt: null,
        layoutX: { not: null },
        layoutY: { not: null },
        layoutZ: { not: null },
      },
    },
    select: {
      parentId: true,
      childId: true,
      creditScore: true,
    },
  });

  return rows;
}
