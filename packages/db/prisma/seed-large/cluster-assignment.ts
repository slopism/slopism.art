import { SEED_CONFIG, type SeedNode } from "./generator";

export type EmergentCluster = {
  id: string;
  centroidX: number;
  centroidY: number;
  centroidZ: number;
  nodeCount: number;
};

export function assignEmergentClusters(nodes: SeedNode[]): EmergentCluster[] {
  const bins = new Map<string, number[]>();
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const x = Math.floor(node.layoutX / SEED_CONFIG.clusterCellSize);
    const y = Math.floor(node.layoutY / SEED_CONFIG.clusterCellSize);
    const z = Math.floor(node.layoutZ / SEED_CONFIG.clusterCellSize);
    const key = `${x},${y},${z}`;
    const list = bins.get(key) ?? [];
    list.push(i);
    bins.set(key, list);
  }

  const clusters: EmergentCluster[] = [];
  let clusterIdx = 0;
  for (const memberIndexes of bins.values()) {
    if (memberIndexes.length < SEED_CONFIG.clusterMinNodes) continue;
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (const idx of memberIndexes) {
      sx += nodes[idx].layoutX;
      sy += nodes[idx].layoutY;
      sz += nodes[idx].layoutZ;
    }
    const clusterId = `cluster_${clusterIdx.toString().padStart(3, "0")}`;
    for (const idx of memberIndexes) nodes[idx].clusterId = clusterId;
    clusters.push({
      id: clusterId,
      centroidX: sx / memberIndexes.length,
      centroidY: sy / memberIndexes.length,
      centroidZ: sz / memberIndexes.length,
      nodeCount: memberIndexes.length,
    });
    clusterIdx++;
  }
  return clusters;
}
