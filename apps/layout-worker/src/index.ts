import { settings } from "./settings.js";
import {
  fetchDirtyNodes,
  fetchNeighborhood,
  writePositions,
  bulkClearDirtyFlags,
  markInvalidPositionsDirty,
  fetchAllNodesAndEdges,
  countUnpositionedDirtyNodes,
} from "./services/layout.service.js";
import {
  fetchSettledNodes,
  countSettledNodes,
  fetchAllPositionedNodes,
  fetchAllPositionedEdges,
  writeClusterAssignments,
} from "./services/cluster.service.js";
import {
  writeOctreeNodesWithRootLayers,
} from "./services/octree.service.js";
import { generateMacroAreaLabels } from "./services/area-labeling.service.js";
import { simulateSubgraph } from "./layout/simulation.js";
import { selectFreeNodeIds } from "./layout/free-node-selection.js";
import { dbscan } from "./clustering/dbscan.js";
import { computeShapeDescriptor } from "./clustering/descriptors.js";
import { buildOctree } from "./octree/build.js";
import { propagateSummaries } from "./octree/summarize.js";
import { buildRootTopology } from "./octree/topology.js";
import type { ClusterData } from "./services/cluster.service.js";

const DBSCAN_EPS = 50;
const DBSCAN_MIN_PTS = 3;
const OCTREE_MAX_PER_LEAF = 200;
const OCTREE_SAMPLE_BUDGET = 1000;
const COORD_MAX = 1e4;

/** Filter nodes with diverged positions (matching octree builder threshold). */
function filterSaneNodes<T extends { x: number; y: number; z: number }>(nodes: T[]): T[] {
  return nodes.filter(
    (n) =>
      Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.z) &&
      Math.abs(n.x) < COORD_MAX && Math.abs(n.y) < COORD_MAX && Math.abs(n.z) < COORD_MAX,
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Map positioned nodes to octree input format. */
function toOctreeInput(
  nodes: { id: string; x: number; y: number; z: number; clusterId: string | null }[],
) {
  return nodes.map((n) => ({
    id: n.id,
    x: n.x,
    y: n.y,
    z: n.z,
    clusterId: n.clusterId,
  }));
}

async function processDirtyNodes(): Promise<number> {
  const dirtyNodes = await fetchDirtyNodes(settings.DIRTY_BATCH_SIZE);
  if (dirtyNodes.length === 0) return 0;

  console.log(`Processing ${dirtyNodes.length} dirty nodes`);
  const settledDirtyIds = new Set<string>();

  for (const dirty of dirtyNodes) {
    if (settledDirtyIds.has(dirty.id)) {
      continue;
    }

    const neighborhood = await fetchNeighborhood(dirty.id, 2, {
      spatialNeighborLimit: settings.SPATIAL_NEIGHBOR_LIMIT,
      spatialNeighborRadius: settings.SPATIAL_NEIGHBOR_RADIUS,
    });
    const freeNodeIds = selectFreeNodeIds(
      neighborhood.nodes,
      neighborhood.edges,
      {
        strongNeighborRatio: settings.STRONG_NEIGHBOR_FREE_RATIO,
        strongNeighborMinCredit: settings.STRONG_NEIGHBOR_MIN_CREDIT,
      },
    );
    if (freeNodeIds.size === 0) {
      freeNodeIds.add(dirty.id);
    }
    const positions = simulateSubgraph(
      neighborhood.nodes,
      neighborhood.edges,
      {
        baseMass: settings.BASE_MASS,
        iterations: settings.SIMULATION_ITERATIONS,
        stabilityThreshold: settings.STABILITY_THRESHOLD,
      },
      freeNodeIds,
    );

    // Only write positions for free (dirty) nodes — don't overwrite stable neighbors
    const updates = [...positions.entries()]
      .filter(([id]) => freeNodeIds.has(id))
      .map(([id, pos]) => ({
        id,
        x: pos.x,
        y: pos.y,
        z: pos.z,
      }));

    if (updates.length > 0) {
      const clearedIds = updates.map((update) => update.id);
      await writePositions(updates, { clearDirtyForIds: clearedIds });
      for (const id of clearedIds) {
        settledDirtyIds.add(id);
      }
    }
  }

  return settledDirtyIds.size;
}

/** Track the last time we ran octree maintenance */
let lastOctreePass = new Date(0);
let octreePassesSinceAreaLabels = 0;

async function runOctreeMaintenance(): Promise<void> {
  // Trigger by amount OR time to balance cost and freshness.
  const settledCount = await countSettledNodes(lastOctreePass);
  if (settledCount === 0) return;

  const elapsedMs = Date.now() - lastOctreePass.getTime();
  const hitCountThreshold = settledCount >= settings.MIN_SETTLED_FOR_OCTREE;
  const hitTimeThreshold = elapsedMs >= settings.MAX_OCTREE_DELAY_MS;
  if (!hitCountThreshold && !hitTimeThreshold) return;

  // 1. Fetch nodes that were settled since last octree pass
  const settledNodes = await fetchSettledNodes(
    lastOctreePass,
    settings.SETTLED_FETCH_LIMIT,
  );
  if (settledNodes.length === 0) return;

  console.log(
    `Octree maintenance: settled=${settledCount}, batch=${settledNodes.length}, elapsed=${Math.round(elapsedMs / 1000)}s`,
  );

  // 2. Run DBSCAN on their positions
  const points = settledNodes.map((n) => ({
    id: n.id,
    x: n.x,
    y: n.y,
    z: n.z,
  }));

  const clusterLabels = dbscan(points, DBSCAN_EPS, DBSCAN_MIN_PTS);

  // 3. Compute cluster data
  const pointMap = new Map(points.map((p) => [p.id, p]));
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
  for (const [clusterId, pts] of clusterPoints) {
    const descriptor = computeShapeDescriptor(pts);
    clusters.push({
      clusterId,
      centroidX: descriptor.centroid.x,
      centroidY: descriptor.centroid.y,
      centroidZ: descriptor.centroid.z,
      nodeCount: pts.length,
      avgCreditScore: 0, // TODO: compute from edges
      descriptor,
    });
  }

  // 4. Write cluster assignments
  const assignments = [...clusterLabels.entries()].map(
    ([nodeId, clusterId]) => ({ nodeId, clusterId }),
  );
  await writeClusterAssignments(assignments, clusters);

  // 5. Build/update octree from all positioned nodes
  const allNodes = await fetchAllPositionedNodes();
  const allEdges = await fetchAllPositionedEdges();
  const saneNodes = filterSaneNodes(allNodes);
  const tree = buildOctree(toOctreeInput(saneNodes), { maxPerLeaf: OCTREE_MAX_PER_LEAF, sampleBudget: OCTREE_SAMPLE_BUDGET });
  propagateSummaries(tree);
  const rootLayers = buildRootTopology(tree.bounds, saneNodes, allEdges);

  // 6. Write octree nodes to DB
  await writeOctreeNodesWithRootLayers(tree, rootLayers);
  await refreshMacroAreaLabels();

  // Advance watermark to max processed timestamp.
  const maxUpdatedAt = settledNodes.reduce<Date>(
    (acc, n) => (n.updatedAt > acc ? n.updatedAt : acc),
    lastOctreePass,
  );
  if (maxUpdatedAt.getTime() <= lastOctreePass.getTime()) {
    lastOctreePass = new Date(lastOctreePass.getTime() + 1);
  } else {
    lastOctreePass = maxUpdatedAt;
  }
  console.log(
    `Octree maintenance complete: ${clusters.length} clusters, ${allNodes.length} nodes in tree`,
  );
}

/**
 * Fast-settle pre-positioned nodes and build octree directly.
 * Skips simulation (positions from seed are good) and DBSCAN
 * (clusters already assigned by seed). Just clears dirty flags
 * and builds the octree from all positioned nodes.
 */
async function fastSettleAndBuildOctree(): Promise<boolean> {
  const cleared = await bulkClearDirtyFlags();
  if (cleared === 0) return false;

  console.log(`Fast-settled ${cleared} pre-positioned nodes`);

  // Build octree directly from all positioned nodes (skip DBSCAN)
  const allNodes = await fetchAllPositionedNodes();
  const allEdges = await fetchAllPositionedEdges();
  const saneNodes = filterSaneNodes(allNodes);
  console.log(`Building octree from ${allNodes.length} positioned nodes (${allNodes.length - saneNodes.length} filtered)`);

  const tree = buildOctree(toOctreeInput(saneNodes), { maxPerLeaf: OCTREE_MAX_PER_LEAF, sampleBudget: OCTREE_SAMPLE_BUDGET });
  propagateSummaries(tree);
  const rootLayers = buildRootTopology(tree.bounds, saneNodes, allEdges);

  await writeOctreeNodesWithRootLayers(tree, rootLayers);
  await refreshMacroAreaLabels();

  lastOctreePass = new Date();
  console.log(
    `Octree build complete: ${allNodes.length} nodes in tree`,
  );
  return true;
}

async function refreshMacroAreaLabels(): Promise<void> {
  if (!settings.OPENAI_API_KEY) return;
  octreePassesSinceAreaLabels += 1;
  if (octreePassesSinceAreaLabels < settings.AREA_LABEL_REFRESH_EVERY_OCTREE_PASSES) {
    return;
  }
  const result = await generateMacroAreaLabels();
  octreePassesSinceAreaLabels = 0;
  if (result.skipped === "unchanged" || result.skipped === "no-key") {
    return;
  }
  console.log(
    `Area labels updated: ${result.updated}/${result.targets} macro areas`,
  );
}

/**
 * Cold-start: when many dirty nodes have no positions, run a full-graph
 * simulation so all nodes settle together. Processing one-at-a-time from
 * scratch causes nodes to fly to clamp boundaries (no stable neighbors
 * to anchor against).
 *
 * After cold start, the normal incremental loop handles future arrivals.
 */
async function coldStartSimulation(): Promise<boolean> {
  const unpositioned = await countUnpositionedDirtyNodes();
  if (unpositioned < 2) return false;

  if (unpositioned > settings.COLD_START_FULL_MAX_NODES) {
    console.log(
      `Cold start skipped: ${unpositioned} unpositioned nodes exceeds limit ${settings.COLD_START_FULL_MAX_NODES}; using incremental passes`,
    );
    return false;
  }

  console.log(`Cold start: ${unpositioned} unpositioned dirty nodes — running full-graph simulation`);

  const { nodes, edges } = await fetchAllNodesAndEdges();

  // All nodes participate freely (no anchoring)
  const positions = simulateSubgraph(
    nodes,
    edges,
    {
      baseMass: settings.BASE_MASS,
      iterations: settings.SIMULATION_ITERATIONS,
      stabilityThreshold: settings.STABILITY_THRESHOLD,
    },
  );

  const updates = [...positions.entries()].map(([id, pos]) => ({
    id,
    x: pos.x,
    y: pos.y,
    z: pos.z,
  }));

  if (updates.length > 0) {
    const dirtyIds = nodes
      .filter((n) => n.layoutX === null || n.layoutY === null || n.layoutZ === null)
      .map((n) => n.id);
    await writePositions(updates, { clearDirtyForIds: dirtyIds });
  }

  console.log(`Cold start complete: positioned ${updates.length} nodes`);
  return true;
}

async function main(): Promise<void> {
  console.log("layout-worker started");
  console.log(
    `Config: poll=${settings.POLL_INTERVAL_MS}ms, batch=${settings.DIRTY_BATCH_SIZE}, iterations=${settings.SIMULATION_ITERATIONS}, baseMass=${settings.BASE_MASS}`,
  );

  // Startup recovery: fix invalid positions, then handle bulk dirty nodes.
  try {
    const recovered = await markInvalidPositionsDirty();
    if (recovered > 0) {
      console.log(`Recovered ${recovered} invalid nodes (re-marked dirty)`);
    }

    // Cold start: if many dirty nodes have no positions, simulate them all
    // together so they settle properly (one-at-a-time fails without anchors).
    const didColdStart = await coldStartSimulation();
    if (didColdStart) {
      console.log("Cold start complete. Building octree...");
      await runOctreeMaintenance();
    }

    // Fast-settle: if pre-positioned dirty nodes remain (e.g. from seed),
    // clear their flags and build octree without simulation.
    const didFastSettle = await fastSettleAndBuildOctree();
    if (didFastSettle) {
      console.log("Fast-settle complete. Entering normal loop.");
    }
  } catch (err) {
    console.error("Error in startup:", err);
  }

  while (true) {
    try {
      const processed = await processDirtyNodes();
      if (processed > 0) {
        console.log(`Pass complete: ${processed} dirty nodes processed`);

        // Run octree maintenance after positions settle
        try {
          await runOctreeMaintenance();
        } catch (err) {
          console.error("Error in octree maintenance:", err);
        }

        // Backlog exists: keep draining without waiting a full poll interval.
        continue;
      }
    } catch (err) {
      console.error("Error in layout pass:", err);
    }

    await sleep(settings.POLL_INTERVAL_MS);
  }
}

main().catch((err) => {
  console.error("Fatal error in layout-worker:", err);
  process.exit(1);
});
