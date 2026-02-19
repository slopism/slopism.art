import type {
  MockGraphData,
  GraphNode,
  GraphEdge,
  GraphCluster,
  GraphChain,
} from "../types";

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
  "the hollow archive",
  "ghost frequencies",
  "liquid scripture",
  "forgotten protocols",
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
 * Generates deterministic mock graph data.
 * ~10,000 nodes across 12 clusters with hub-based edges.
 * Uses O(n) edge generation — no quadratic nearest-neighbor search.
 */
export function generateMockGraph(seed = 42): MockGraphData {
  const rng = mulberry32(seed);

  const numClusters = 12;
  const nodesPerCluster = [
    700, 650, 580, 550, 520, 480, 450, 420, 400, 370, 340, 300,
  ];
  const clusterSpread = [
    4.5, 4, 4, 4.5, 3.5, 4, 4, 3, 3.5, 3.5, 3, 2.5,
  ];

  // Cluster centers — organic branching arrangement
  const clusterCenters: Array<{ x: number; y: number; z: number }> = [];
  // First cluster at origin, rest branch outward with enough spacing for structure
  clusterCenters.push({ x: 0, y: 0, z: 0 });
  for (let i = 1; i < numClusters; i++) {
    // Place near a random existing cluster but with enough distance for separation
    const parent = clusterCenters[Math.floor(rng() * clusterCenters.length)];
    const angle = rng() * Math.PI * 2;
    const elevation = (rng() - 0.5) * Math.PI;
    const distance = 10 + rng() * 8; // 10-18 units apart
    clusterCenters.push({
      x: parent.x + Math.cos(angle) * Math.cos(elevation) * distance,
      y: parent.y + Math.sin(angle) * Math.cos(elevation) * distance,
      z: parent.z + Math.sin(elevation) * distance * 0.6,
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
        payload: {
          text: SURREALIST_SENTENCES[
            Math.floor(rng() * SURREALIST_SENTENCES.length)
          ],
        },
        agentDisplayName:
          AGENT_NAMES[Math.floor(rng() * AGENT_NAMES.length)],
      };
      clusterNodes.push(node);
      nodes.push(node);
    }

    nodesByCluster.set(clusterId, clusterNodes);
  }

  // Compute local density
  for (const [, clusterNodes] of nodesByCluster) {
    const density = Math.min(1, clusterNodes.length / 1200);
    for (const node of clusterNodes) {
      node.localDensity = density;
    }
  }

  // Generate edges — O(n) hub-based approach
  const edges = generateEdges(nodesByCluster, rng);

  // Build a golden chain across clusters
  const chains = buildChains(
    nodes,
    edges,
    nodesByCluster,
    Array.from(nodesByCluster.keys()),
    rng,
  );

  return { nodes, edges, clusters, chains };
}

/**
 * O(n) edge generation with preferential attachment.
 * Creates hub nodes with many connections (fan-like patterns).
 */
function generateEdges(
  nodesByCluster: Map<string, GraphNode[]>,
  rng: () => number,
): GraphEdge[] {
  const edges: GraphEdge[] = [];
  const edgeSet = new Set<string>();
  const degree = new Map<string, number>();

  function addEdge(src: GraphNode, tgt: GraphNode, cross: boolean) {
    const key = src.id < tgt.id ? `${src.id}-${tgt.id}` : `${tgt.id}-${src.id}`;
    if (edgeSet.has(key)) return;
    edgeSet.add(key);
    degree.set(src.id, (degree.get(src.id) ?? 0) + 1);
    degree.set(tgt.id, (degree.get(tgt.id) ?? 0) + 1);
    edges.push({
      id: `edge-${edges.length}`,
      sourceId: src.id,
      targetId: tgt.id,
      creditScore: rng() * 10,
      isCrossCluster: cross,
    });
  }

  // Intra-cluster: random connections + hub preferential attachment
  for (const [, clusterNodes] of nodesByCluster) {
    const n = clusterNodes.length;

    // Designate ~5% as hubs
    const hubCount = Math.max(3, Math.floor(n * 0.05));
    const hubs = clusterNodes.slice(0, hubCount);

    // Each regular node connects to 2-4 random nodes in same cluster
    for (let i = 0; i < n; i++) {
      const node = clusterNodes[i];
      const connectCount = 2 + Math.floor(rng() * 3);
      for (let c = 0; c < connectCount; c++) {
        const targetIdx = Math.floor(rng() * n);
        if (targetIdx !== i) {
          addEdge(node, clusterNodes[targetIdx], false);
        }
      }
    }

    // Hubs get extra connections (30-80 edges) — creates fan-like filaments
    for (const hub of hubs) {
      const extraEdges = 30 + Math.floor(rng() * 50);
      for (let e = 0; e < extraEdges; e++) {
        const targetIdx = Math.floor(rng() * n);
        addEdge(hub, clusterNodes[targetIdx], false);
      }
    }
  }

  // Inter-cluster bridges
  const clusterIds = Array.from(nodesByCluster.keys());
  for (let ci = 0; ci < clusterIds.length; ci++) {
    for (let cj = ci + 1; cj < clusterIds.length; cj++) {
      const nodesA = nodesByCluster.get(clusterIds[ci])!;
      const nodesB = nodesByCluster.get(clusterIds[cj])!;

      // Bridge density based on cluster proximity
      const bridgeCount = 3 + Math.floor(rng() * 8);
      for (let b = 0; b < bridgeCount; b++) {
        const a = nodesA[Math.floor(rng() * nodesA.length)];
        const target = nodesB[Math.floor(rng() * nodesB.length)];
        addEdge(a, target, true);
      }
    }
  }

  return edges;
}

function buildChains(
  nodes: GraphNode[],
  edges: GraphEdge[],
  nodesByCluster: Map<string, GraphNode[]>,
  clusterIds: string[],
  rng: () => number,
): GraphChain[] {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    if (!adjacency.has(edge.sourceId)) adjacency.set(edge.sourceId, []);
    if (!adjacency.has(edge.targetId)) adjacency.set(edge.targetId, []);
    adjacency.get(edge.sourceId)!.push(edge.targetId);
    adjacency.get(edge.targetId)!.push(edge.sourceId);
  }

  // Walk from a genesis node across clusters
  const startCluster = nodesByCluster.get(clusterIds[0])!;
  const startNode = startCluster[0];
  const visited = new Set<string>();
  const path: string[] = [startNode.id];
  visited.add(startNode.id);

  let current = startNode.id;
  const targetLength = 10 + Math.floor(rng() * 5);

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
