import { settings } from "./settings.js";
import { simulateSubgraph } from "./layout/simulation.js";
import { buildOctree } from "./octree/build.js";
import { propagateSummaries } from "./octree/summarize.js";
import { buildRootTopology } from "./octree/topology.js";
import { fetchAllNodesAndEdges, writePositions } from "./services/layout.service.js";
import { writeOctreeNodesWithRootLayers } from "./services/octree.service.js";

const MAX_PER_LEAF = 200;
const SAMPLE_BUDGET = 1000;

function parseNumberArg(args: string[], name: string, fallback: number): number {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (!fromArg) return fallback;
  const parsed = Number(fromArg.split("=")[1]);
  return Number.isFinite(parsed) ? parsed : fallback;
}

async function main() {
  const args = process.argv.slice(2);
  const maxNodes = Math.max(10, Math.floor(parseNumberArg(args, "max-nodes", 2500)));

  const { nodes, edges } = await fetchAllNodesAndEdges();
  if (nodes.length === 0) {
    console.log("No nodes found. Nothing to lay out.");
    return;
  }

  if (nodes.length > maxNodes) {
    throw new Error(
      `Refusing full-graph simulation for ${nodes.length} nodes. Raise --max-nodes if this is intentional.`,
    );
  }

  console.log(`Simulating full graph: ${nodes.length} nodes, ${edges.length} edges`);
  const positions = simulateSubgraph(
    nodes,
    edges,
    {
      baseMass: settings.BASE_MASS,
      iterations: settings.SIMULATION_ITERATIONS,
      stabilityThreshold: settings.STABILITY_THRESHOLD,
    },
  );

  const updates = [...positions.entries()].map(([id, position]) => ({
    id,
    x: position.x,
    y: position.y,
    z: position.z,
  }));

  await writePositions(updates, { clearDirtyForIds: nodes.map((node) => node.id) });

  const points = updates.map((update) => ({
    id: update.id,
    x: update.x,
    y: update.y,
    z: update.z,
    clusterId: null,
  }));

  const tree = buildOctree(points, {
    maxPerLeaf: MAX_PER_LEAF,
    sampleBudget: SAMPLE_BUDGET,
  });
  propagateSummaries(tree);
  const rootLayers = buildRootTopology(tree.bounds, points, edges);
  await writeOctreeNodesWithRootLayers(tree, rootLayers);

  console.log(`Full-graph simulation complete: wrote ${updates.length} positions`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
