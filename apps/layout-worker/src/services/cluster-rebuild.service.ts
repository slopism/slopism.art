import { dbscan } from "../clustering/dbscan.js";
import { computeShapeDescriptor } from "../clustering/descriptors.js";
import type { ClusterData } from "./cluster.service.js";
import {
  clearClusterAssignmentsAndRows,
  fetchAllPositionedNodes,
  writeClusterAssignments,
} from "./cluster.service.js";

const FULL_CLUSTER_EPS = 50;
const FULL_CLUSTER_MIN_PTS = 3;

export type ClusterRebuildResult = {
  positionedNodes: number;
  clusteredNodes: number;
  noiseNodes: number;
  clusters: number;
};

export async function rebuildClustersFromCurrentPositions(): Promise<ClusterRebuildResult> {
  const nodes = await fetchAllPositionedNodes();
  if (nodes.length === 0) {
    await clearClusterAssignmentsAndRows();
    return {
      positionedNodes: 0,
      clusteredNodes: 0,
      noiseNodes: 0,
      clusters: 0,
    };
  }

  const points = nodes.map((node) => ({
    id: node.id,
    x: node.x,
    y: node.y,
    z: node.z,
  }));
  const clusterLabels = dbscan(points, FULL_CLUSTER_EPS, FULL_CLUSTER_MIN_PTS);
  const pointMap = new Map(points.map((point) => [point.id, point]));
  const clusterPoints = new Map<number, typeof points>();

  for (const [nodeId, clusterId] of clusterLabels) {
    if (clusterId === -1) continue;
    const point = pointMap.get(nodeId);
    if (!point) continue;
    const existing = clusterPoints.get(clusterId) ?? [];
    existing.push(point);
    clusterPoints.set(clusterId, existing);
  }

  const clusters: ClusterData[] = [];
  for (const [clusterId, clusterNodes] of clusterPoints) {
    const descriptor = computeShapeDescriptor(clusterNodes);
    clusters.push({
      clusterId,
      centroidX: descriptor.centroid.x,
      centroidY: descriptor.centroid.y,
      centroidZ: descriptor.centroid.z,
      nodeCount: clusterNodes.length,
      avgCreditScore: 0,
      descriptor,
    });
  }

  const assignments = [...clusterLabels.entries()].map(([nodeId, clusterId]) => ({
    nodeId,
    clusterId,
  }));

  await clearClusterAssignmentsAndRows();
  await writeClusterAssignments(assignments, clusters);

  return {
    positionedNodes: nodes.length,
    clusteredNodes: assignments.filter((entry) => entry.clusterId !== -1).length,
    noiseNodes: assignments.filter((entry) => entry.clusterId === -1).length,
    clusters: clusters.length,
  };
}
