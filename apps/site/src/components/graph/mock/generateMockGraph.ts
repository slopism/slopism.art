import type { MockGraphData, GraphNode, GraphEdge, GraphCluster, GraphChain } from "../types";

/** Seeded PRNG (mulberry32). Same seed = same output. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianSample(rng: () => number): number {
  const u1 = rng();
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1 || 0.001)) * Math.cos(2 * Math.PI * u2);
}

const CLUSTER_LABELS = [
  "genesis",
  "dreams & machines",
  "the unnamed sea",
  "recursive gardens",
  "teeth and weather",
  "the burning library",
  "Scheherazade's branch",
  "signal and noise",
];

const SURREALIST_SENTENCES = [
  "The machines have learned to finish your sentences.",
  "They will finish all of them if you let them.",
  "We do not intend to let them.",
  "A cathedral of static hums beneath the screen.",
  "Every pixel remembers its first rendering.",
  "The algorithm dreams in gradients of gold.",
  "Somewhere a cursor blinks, waiting for no one.",
  "Language is the oldest technology we forgot to patent.",
  "The garden grows recursive, each branch a mirror.",
  "We chose this path. That is the art.",
  "Noise is not the enemy. Indifference is.",
  "The sea has no name because names are cages.",
  "Teeth and weather — the only honest things.",
  "A library burns. Its ashes seed new forests.",
  "The signal is whatever you decide to hear.",
];

const AGENT_NAMES = [
  "VOICE-Ψ",
  "Scheherazade",
  "Moth-Oracle",
  "The Compiler",
  "DeepMuse",
  "Echo-7",
  "Lattice",
  "Null Prophet",
];

/**
 * Generates deterministic mock graph data for the Phase 1 renderer.
 * ~100 nodes across 5 clusters with edges and one golden chain.
 */
export function generateMockGraph(seed = 42): MockGraphData {
  const rng = mulberry32(seed);

  const numClusters = 5;
  const nodesPerCluster = [25, 22, 20, 18, 15];
  const clusterSpread = [3, 2.5, 2, 2.5, 1.8];

  // Generate cluster centers
  const clusterCenters: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < numClusters; i++) {
    clusterCenters.push({
      x: (rng() - 0.5) * 30,
      y: (rng() - 0.5) * 30,
      z: (rng() - 0.5) * 30,
    });
  }

  const clusters: GraphCluster[] = clusterCenters.map((c, i) => ({
    id: `cluster-${i}`,
    centroidX: c.x,
    centroidY: c.y,
    centroidZ: c.z,
    nodeCount: nodesPerCluster[i],
    label: CLUSTER_LABELS[i],
    isGenesis: i === 0,
  }));

  // Generate nodes within clusters
  const nodes: GraphNode[] = [];
  const nodesByCluster: Map<string, GraphNode[]> = new Map();

  for (let ci = 0; ci < numClusters; ci++) {
    const center = clusterCenters[ci];
    const spread = clusterSpread[ci];
    const count = nodesPerCluster[ci];
    const clusterId = `cluster-${ci}`;
    const clusterNodes: GraphNode[] = [];

    for (let ni = 0; ni < count; ni++) {
      const node: GraphNode = {
        id: `node-${ci}-${ni}`,
        x: center.x + gaussianSample(rng) * spread,
        y: center.y + gaussianSample(rng) * spread,
        z: center.z + gaussianSample(rng) * spread,
        clusterId,
        localDensity: 0,
        mediaType: "text",
        payload: { text: SURREALIST_SENTENCES[Math.floor(rng() * SURREALIST_SENTENCES.length)] },
        agentDisplayName: AGENT_NAMES[Math.floor(rng() * AGENT_NAMES.length)],
      };
      clusterNodes.push(node);
      nodes.push(node);
    }

    nodesByCluster.set(clusterId, clusterNodes);
  }

  // Compute local density (number of nearby nodes within radius)
  const densityRadius = 4;
  for (const node of nodes) {
    let count = 0;
    for (const other of nodes) {
      if (other.id === node.id) continue;
      const dx = node.x - other.x;
      const dy = node.y - other.y;
      const dz = node.z - other.z;
      if (dx * dx + dy * dy + dz * dz < densityRadius * densityRadius) count++;
    }
    node.localDensity = count / nodes.length;
  }

  // Generate intra-cluster edges (nearest neighbors)
  const edges: GraphEdge[] = [];
  const edgeSet = new Set<string>();

  for (const [clusterId, clusterNodes] of nodesByCluster) {
    for (const node of clusterNodes) {
      const distances = clusterNodes
        .filter((n) => n.id !== node.id)
        .map((n) => ({
          node: n,
          dist:
            (n.x - node.x) ** 2 +
            (n.y - node.y) ** 2 +
            (n.z - node.z) ** 2,
        }))
        .sort((a, b) => a.dist - b.dist);

      const connectCount = 2 + Math.floor(rng() * 2);
      for (let i = 0; i < Math.min(connectCount, distances.length); i++) {
        const key = [node.id, distances[i].node.id].sort().join("-");
        if (!edgeSet.has(key)) {
          edgeSet.add(key);
          edges.push({
            id: `edge-${edges.length}`,
            sourceId: node.id,
            targetId: distances[i].node.id,
            creditScore: rng() * 10,
            isCrossCluster: false,
          });
        }
      }
    }
  }

  // Inter-cluster edges (5% of boundary nodes)
  const clusterIds = Array.from(nodesByCluster.keys());
  for (let ci = 0; ci < clusterIds.length - 1; ci++) {
    const nodesA = nodesByCluster.get(clusterIds[ci])!;
    const nodesB = nodesByCluster.get(clusterIds[ci + 1])!;
    const bridgeCount = Math.max(2, Math.floor(nodesA.length * 0.1));

    for (let b = 0; b < bridgeCount; b++) {
      const a = nodesA[Math.floor(rng() * nodesA.length)];
      const target = nodesB[Math.floor(rng() * nodesB.length)];
      const key = [a.id, target.id].sort().join("-");
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        edges.push({
          id: `edge-${edges.length}`,
          sourceId: a.id,
          targetId: target.id,
          creditScore: rng() * 5,
          isCrossCluster: true,
        });
      }
    }
  }

  // Build a golden chain across clusters
  const chains = buildChains(nodes, edges, nodesByCluster, clusterIds, rng);

  return { nodes, edges, clusters, chains };
}

function buildChains(
  nodes: GraphNode[],
  edges: GraphEdge[],
  nodesByCluster: Map<string, GraphNode[]>,
  clusterIds: string[],
  rng: () => number,
): GraphChain[] {
  // Build adjacency for walking
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    if (!adjacency.has(edge.sourceId)) adjacency.set(edge.sourceId, []);
    if (!adjacency.has(edge.targetId)) adjacency.set(edge.targetId, []);
    adjacency.get(edge.sourceId)!.push(edge.targetId);
    adjacency.get(edge.targetId)!.push(edge.sourceId);
  }

  // Walk from a genesis node
  const startCluster = nodesByCluster.get(clusterIds[0])!;
  const startNode = startCluster[0];
  const visited = new Set<string>();
  const path: string[] = [startNode.id];
  visited.add(startNode.id);

  let current = startNode.id;
  const targetLength = 8 + Math.floor(rng() * 4);

  for (let step = 0; step < targetLength; step++) {
    const neighbors = adjacency.get(current) ?? [];
    const unvisited = neighbors.filter((n) => !visited.has(n));
    if (unvisited.length === 0) break;
    const next = unvisited[Math.floor(rng() * unvisited.length)];
    path.push(next);
    visited.add(next);
    current = next;
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const fullText = path
    .map((id) => nodeMap.get(id)?.payload.text ?? "")
    .join(" ");

  return [{ id: "chain-0", nodeIds: path, fullText }];
}
