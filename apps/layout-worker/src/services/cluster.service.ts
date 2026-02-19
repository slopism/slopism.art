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

  // Upsert cluster rows
  for (const cluster of clusters) {
    const existing = await prisma.cluster.findFirst({
      where: {
        centroidX: { gte: cluster.centroidX - 0.001, lte: cluster.centroidX + 0.001 },
        centroidY: { gte: cluster.centroidY - 0.001, lte: cluster.centroidY + 0.001 },
        centroidZ: { gte: cluster.centroidZ - 0.001, lte: cluster.centroidZ + 0.001 },
      },
    });

    if (existing) {
      await prisma.cluster.update({
        where: { id: existing.id },
        data: {
          centroidX: cluster.centroidX,
          centroidY: cluster.centroidY,
          centroidZ: cluster.centroidZ,
          nodeCount: cluster.nodeCount,
          avgCreditScore: cluster.avgCreditScore,
          pcaAxes: cluster.descriptor.axes,
          pcaSpreads: cluster.descriptor.spreads,
        },
      });
      clusterIdMap.set(cluster.clusterId, existing.id);
    } else {
      const created = await prisma.cluster.create({
        data: {
          centroidX: cluster.centroidX,
          centroidY: cluster.centroidY,
          centroidZ: cluster.centroidZ,
          nodeCount: cluster.nodeCount,
          avgCreditScore: cluster.avgCreditScore,
          pcaAxes: cluster.descriptor.axes,
          pcaSpreads: cluster.descriptor.spreads,
        },
      });
      clusterIdMap.set(cluster.clusterId, created.id);
    }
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

  for (const [dbClusterId, nodeIds] of updatesByCluster) {
    await prisma.node.updateMany({
      where: { id: { in: nodeIds } },
      data: { clusterId: dbClusterId },
    });
  }

  return clusterIdMap;
}

/**
 * Fetch recently settled nodes (layoutUpdatedAt set within the given window).
 */
export async function fetchSettledNodes(
  since: Date,
  limit: number,
): Promise<{ id: string; x: number; y: number; z: number }[]> {
  const rows = await prisma.node.findMany({
    where: {
      layoutUpdatedAt: { gte: since },
      layoutX: { not: null },
      layoutY: { not: null },
      layoutZ: { not: null },
    },
    take: limit,
    select: {
      id: true,
      layoutX: true,
      layoutY: true,
      layoutZ: true,
    },
  });

  return rows.map((r) => ({
    id: r.id,
    x: r.layoutX!,
    y: r.layoutY!,
    z: r.layoutZ!,
  }));
}

/**
 * Fetch all positioned nodes (for full octree rebuild).
 */
export async function fetchAllPositionedNodes(): Promise<
  { id: string; x: number; y: number; z: number; clusterId: string | null }[]
> {
  const rows = await prisma.node.findMany({
    where: {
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
    },
  });

  return rows.map((r) => ({
    id: r.id,
    x: r.layoutX!,
    y: r.layoutY!,
    z: r.layoutZ!,
    clusterId: r.clusterId,
  }));
}
