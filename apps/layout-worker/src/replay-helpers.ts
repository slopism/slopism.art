import { settings } from "./settings.js";
import {
  fetchDirtyNodes,
  fetchNeighborhood,
  writePositions,
} from "./services/layout.service.js";
import {
  fetchAllPositionedNodes,
  fetchAllPositionedEdges,
} from "./services/cluster.service.js";
import { writeOctreeNodesWithRootLayers } from "./services/octree.service.js";
import { generateMacroAreaLabels } from "./services/area-labeling.service.js";
import { simulateSubgraph } from "./layout/simulation.js";
import { selectFreeNodeIds } from "./layout/free-node-selection.js";
import { buildOctree } from "./octree/build.js";
import { propagateSummaries } from "./octree/summarize.js";
import { buildRootTopology } from "./octree/topology.js";

const OCTREE_MAX_PER_LEAF = 200;
const OCTREE_SAMPLE_BUDGET = 1000;
const COORD_MAX = 1e4;

function filterSaneNodes<T extends { x: number; y: number; z: number }>(nodes: T[]): T[] {
  return nodes.filter(
    (node) =>
      Number.isFinite(node.x)
      && Number.isFinite(node.y)
      && Number.isFinite(node.z)
      && Math.abs(node.x) < COORD_MAX
      && Math.abs(node.y) < COORD_MAX
      && Math.abs(node.z) < COORD_MAX,
  );
}

function toOctreeInput(
  nodes: { id: string; x: number; y: number; z: number; clusterId: string | null }[],
) {
  return nodes.map((node) => ({
    id: node.id,
    x: node.x,
    y: node.y,
    z: node.z,
    clusterId: node.clusterId,
  }));
}

export async function processDirtyNodesBatch(
  limit = settings.DIRTY_BATCH_SIZE,
  fixedNodeIds: ReadonlySet<string> = new Set(),
): Promise<number> {
  const dirtyNodes = await fetchDirtyNodes(limit);
  if (dirtyNodes.length === 0) return 0;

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
    for (const id of fixedNodeIds) {
      freeNodeIds.delete(id);
    }
    if (freeNodeIds.size === 0) {
      if (!fixedNodeIds.has(dirty.id)) {
        freeNodeIds.add(dirty.id);
      }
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

    const updates = [...positions.entries()]
      .filter(([id]) => freeNodeIds.has(id))
      .map(([id, pos]) => ({
        id,
        x: pos.x,
        y: pos.y,
        z: pos.z,
      }));

    const clearedIds = [
      ...new Set(
        (updates.length > 0 ? updates.map((update) => update.id) : [])
          .concat(dirtyNodes.filter((node) => fixedNodeIds.has(node.id)).map((node) => node.id))
          .concat(fixedNodeIds.has(dirty.id) ? [dirty.id] : []),
      ),
    ];

    if (updates.length === 0 && clearedIds.length === 0) {
      continue;
    }
    await writePositions(updates, { clearDirtyForIds: clearedIds });
    for (const id of clearedIds) {
      settledDirtyIds.add(id);
    }
  }

  return settledDirtyIds.size;
}

export async function drainDirtyNodes(
  maxPasses = 10_000,
  fixedNodeIds: ReadonlySet<string> = new Set(),
): Promise<number> {
  let totalProcessed = 0;
  for (let pass = 0; pass < maxPasses; pass++) {
    const processed = await processDirtyNodesBatch(settings.DIRTY_BATCH_SIZE, fixedNodeIds);
    if (processed === 0) {
      return totalProcessed;
    }
    totalProcessed += processed;
  }
  throw new Error(`Dirty layout drain exceeded ${maxPasses} passes`);
}

export async function rebuildOctreeFromCurrentPositions(): Promise<number> {
  const allNodes = await fetchAllPositionedNodes();
  const allEdges = await fetchAllPositionedEdges();
  const saneNodes = filterSaneNodes(allNodes);
  const tree = buildOctree(toOctreeInput(saneNodes), {
    maxPerLeaf: OCTREE_MAX_PER_LEAF,
    sampleBudget: OCTREE_SAMPLE_BUDGET,
  });
  propagateSummaries(tree);
  const rootLayers = buildRootTopology(tree.bounds, saneNodes, allEdges);
  await writeOctreeNodesWithRootLayers(tree, rootLayers);
  if (settings.OPENAI_API_KEY) {
    await generateMacroAreaLabels();
  }
  return saneNodes.length;
}
