/**
 * Phase 3: Node importance / retention scoring.
 * Combines chain heat (LLM scores), connectivity (bridge detection),
 * and spatial value (distance from centroid) into a composite retention score.
 */
import type Graph from "graphology";
import type { ChainScore } from "./judge";
import type { SampledChain } from "./sample";

export type NodeRetention = {
  id: string;
  clusterId: string | null;
  chainHeat: number;
  connectivity: number;
  spatialValue: number;
  composite: number;
  isArticulationPoint: boolean;
  /** Size of the smallest component that would be disconnected if this AP is removed */
  apMinComponentSize: number;
  inTopChain: boolean;
  isGenesis: boolean;
};

/**
 * Detect articulation points (cut vertices) using Tarjan's algorithm.
 * Treats the directed graph as undirected for connectivity analysis.
 * Returns each AP with the size of the smallest subtree it would disconnect.
 */
function findArticulationPoints(graph: Graph): Map<string, number> {
  /** Maps AP → min component size that would be split off */
  const articulationPoints = new Map<string, number>();
  const disc = new Map<string, number>();
  const low = new Map<string, number>();
  const parent = new Map<string, string | null>();
  const subtreeSize = new Map<string, number>();
  const visited = new Set<string>();
  let timer = 0;

  // Build undirected adjacency
  const adj = new Map<string, Set<string>>();
  for (const nodeId of graph.nodes()) {
    adj.set(nodeId, new Set());
  }
  graph.forEachEdge((_edge, _attrs, source, target) => {
    adj.get(source)?.add(target);
    adj.get(target)?.add(source);
  });

  function dfs(u: string): number {
    visited.add(u);
    disc.set(u, timer);
    low.set(u, timer);
    timer++;
    let children = 0;
    let size = 1;
    let minSplit = Infinity;

    for (const v of adj.get(u) ?? []) {
      if (!visited.has(v)) {
        children++;
        parent.set(v, u);
        const childSize = dfs(v);
        size += childSize;

        const lowU = low.get(u) ?? 0;
        const lowV = low.get(v) ?? 0;
        low.set(u, Math.min(lowU, lowV));

        const parentU = parent.get(u);
        if (parentU === null && children > 1) {
          // Root AP: each child subtree would become a separate component
          minSplit = Math.min(minSplit, childSize);
        }
        if (parentU !== null && lowV >= (disc.get(u) ?? 0)) {
          // Non-root AP: the child subtree of size childSize would be disconnected
          minSplit = Math.min(minSplit, childSize);
        }
      } else if (v !== parent.get(u)) {
        const lowU = low.get(u) ?? 0;
        const discV = disc.get(v) ?? 0;
        low.set(u, Math.min(lowU, discV));
      }
    }

    subtreeSize.set(u, size);
    if (minSplit < Infinity) {
      articulationPoints.set(u, minSplit);
    }
    return size;
  }

  for (const nodeId of graph.nodes()) {
    if (!visited.has(nodeId)) {
      parent.set(nodeId, null);
      dfs(nodeId);
    }
  }

  return articulationPoints;
}

/**
 * Compute spatial centroid and max distance from centroid.
 * Uses layout positions from the graph node attributes.
 */
function computeSpatialInfo(graph: Graph, nodePositions: Map<string, [number, number, number]>): {
  centroid: [number, number, number];
  maxDist: number;
  distMap: Map<string, number>;
} {
  let cx = 0, cy = 0, cz = 0;
  let count = 0;
  for (const [_id, [x, y, z]] of nodePositions) {
    cx += x; cy += y; cz += z;
    count++;
  }
  if (count === 0) return { centroid: [0, 0, 0], maxDist: 1, distMap: new Map() };

  cx /= count; cy /= count; cz /= count;

  let maxDist = 0;
  const distMap = new Map<string, number>();
  for (const [id, [x, y, z]] of nodePositions) {
    const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2);
    distMap.set(id, dist);
    if (dist > maxDist) maxDist = dist;
  }

  return { centroid: [cx, cy, cz], maxDist: maxDist || 1, distMap };
}

export function computeRetention(
  graph: Graph,
  chains: SampledChain[],
  scores: Map<string, ChainScore>,
  nodePositions: Map<string, [number, number, number]>,
  genesisNodeIds: Set<string>,
  topChainCount: number = 100,
): Map<string, NodeRetention> {
  console.log("Computing retention scores...");

  // 1. Chain heat: weighted sum of LLM scores for chains a node appears in.
  // Only chains scoring 7+ contribute meaningful heat (the good stuff).
  // Chains below 5 contribute nothing. The scale is exponential to
  // heavily reward nodes in truly great chains.
  const HEAT_FLOOR = 5;
  const HEAT_BOOST_THRESHOLD = 7;
  const chainHeat = new Map<string, number>();
  for (const chain of chains) {
    const score = scores.get(chain.hash);
    if (!score || score.composite < HEAT_FLOOR) continue;
    // Exponential weighting: 6→1, 7→2, 8→4, 9→8, 10→16
    const weight = Math.pow(2, Math.max(0, score.composite - HEAT_BOOST_THRESHOLD + 1));
    for (const nodeId of chain.nodeIds) {
      chainHeat.set(nodeId, (chainHeat.get(nodeId) ?? 0) + weight);
    }
  }

  // 2. Top chains: nodes in the best-scoring chains are protected
  const scoredChains = chains
    .filter((c) => scores.has(c.hash))
    .map((c) => ({ chain: c, composite: scores.get(c.hash)!.composite }))
    .sort((a, b) => b.composite - a.composite);
  const topChains = scoredChains.slice(0, topChainCount);
  const topChainNodes = new Set<string>();
  for (const { chain } of topChains) {
    for (const nodeId of chain.nodeIds) {
      topChainNodes.add(nodeId);
    }
  }

  // 3. Articulation points (with component size info)
  console.log("Finding articulation points...");
  const articulationPoints = findArticulationPoints(graph);
  console.log(`Found ${articulationPoints.size} articulation points`);
  const bigAPs = [...articulationPoints.entries()].filter(([, sz]) => sz >= 10).length;
  const smallAPs = articulationPoints.size - bigAPs;
  console.log(`  ${bigAPs} guard components >= 10 nodes, ${smallAPs} guard small components`);

  // 4. Spatial value
  const { distMap, maxDist } = computeSpatialInfo(graph, nodePositions);

  // 5. Normalize chain heat
  let maxHeat = 0;
  for (const heat of chainHeat.values()) {
    if (heat > maxHeat) maxHeat = heat;
  }
  if (maxHeat === 0) maxHeat = 1;

  // 6. Build retention map
  const retention = new Map<string, NodeRetention>();

  for (const nodeId of graph.nodes()) {
    const clusterId = graph.getNodeAttribute(nodeId, "clusterId") as string | null;
    const heat = (chainHeat.get(nodeId) ?? 0) / maxHeat;
    const isAP = articulationPoints.has(nodeId);
    const apCompSize = articulationPoints.get(nodeId) ?? 0;
    const conn = isAP ? 1 : Math.min(1, (graph.degree(nodeId) ?? 0) / 10);
    const dist = distMap.get(nodeId) ?? 0;
    const spatial = dist / maxDist;
    const inTop = topChainNodes.has(nodeId);
    const isGen = genesisNodeIds.has(nodeId);

    const composite = heat * 0.5 + conn * 0.3 + spatial * 0.2;

    retention.set(nodeId, {
      id: nodeId,
      clusterId,
      chainHeat: heat,
      connectivity: conn,
      spatialValue: spatial,
      composite,
      isArticulationPoint: isAP,
      apMinComponentSize: apCompSize,
      inTopChain: inTop,
      isGenesis: isGen,
    });
  }

  // Stats
  const composites = [...retention.values()].map((r) => r.composite);
  composites.sort((a, b) => a - b);
  const median = composites[Math.floor(composites.length / 2)] ?? 0;
  const p10 = composites[Math.floor(composites.length * 0.1)] ?? 0;
  const p90 = composites[Math.floor(composites.length * 0.9)] ?? 0;
  console.log(`Retention: median=${median.toFixed(3)}, p10=${p10.toFixed(3)}, p90=${p90.toFixed(3)}`);
  console.log(`Protected: ${topChainNodes.size} in top chains, ${articulationPoints.size} articulation, ${genesisNodeIds.size} genesis`);

  return retention;
}
