import { settings } from "./settings.js";
import { simulateSubgraph } from "./layout/simulation.js";
import { buildOctree } from "./octree/build.js";
import { propagateSummaries } from "./octree/summarize.js";
import { buildRootTopology } from "./octree/topology.js";
import { fetchAllNodesAndEdges, writePositions } from "./services/layout.service.js";
import { writeOctreeNodesWithRootLayers } from "./services/octree.service.js";

const MAX_PER_LEAF = 200;
const SAMPLE_BUDGET = 1000;
const DEFAULT_FIXED_IDS = [
  "node_le_cadavre",
  "node_exquis",
  "node_boira",
  "node_le_vin",
  "node_nouveau",
];
const DEFAULT_STRUCTURAL_MIN_VOTES = 3;
const DEFAULT_STRUCTURAL_MIN_NET_SCORE = 1;
const DEFAULT_STRUCTURAL_EDGE_FLOOR = 0.5;
const DEFAULT_SCAFFOLD_EDGE_CREDIT = 0.04;

function parseNumberArg(args: string[], name: string, fallback: number): number {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (!fromArg) return fallback;
  const parsed = Number(fromArg.split("=")[1]);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseStringArg(args: string[], name: string): string | null {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (!fromArg) return null;
  return fromArg.slice(name.length + 3);
}

function parseMode(args: string[]): "all" | "structural" {
  const raw = parseStringArg(args, "mode");
  return raw === "all" ? "all" : "structural";
}

type FullGraphNode = Awaited<ReturnType<typeof fetchAllNodesAndEdges>>["nodes"][number];
type FullGraphEdge = Awaited<ReturnType<typeof fetchAllNodesAndEdges>>["edges"][number];
type SimulationEdge = {
  id: string;
  parentId: string;
  childId: string;
  creditScore: number;
};

type StructuralConfig = {
  minVotes: number;
  minNetScore: number;
  edgeFloor: number;
  scaffoldEdgeCredit: number;
  scaffoldMode: "none" | "per-node";
};

function toStructuralEdges(
  edges: FullGraphEdge[],
  nodeIds: Set<string>,
  config: StructuralConfig,
): SimulationEdge[] {
  const structural = edges
    .filter((edge) =>
      edge.voteCount >= config.minVotes
      && edge.netScore >= config.minNetScore
      && nodeIds.has(edge.parentId)
      && nodeIds.has(edge.childId)
    )
    .map((edge) => ({
      id: edge.id,
      parentId: edge.parentId,
      childId: edge.childId,
      creditScore: Math.max(edge.creditScore, config.edgeFloor),
    }));

  if (config.scaffoldMode === "none") {
    return structural;
  }

  const coveredNodeIds = new Set<string>();
  for (const edge of structural) {
    coveredNodeIds.add(edge.parentId);
    coveredNodeIds.add(edge.childId);
  }

  const scaffoldByNode = new Map<string, { edge: SimulationEdge; strength: number }>();
  for (const edge of edges) {
    if (!nodeIds.has(edge.parentId) || !nodeIds.has(edge.childId)) continue;
    const normalized = {
      id: edge.id,
      parentId: edge.parentId,
      childId: edge.childId,
      creditScore: config.scaffoldEdgeCredit,
    };
    const edgeStrength = Math.max(edge.creditScore, 0);

    for (const nodeId of [edge.parentId, edge.childId]) {
      if (coveredNodeIds.has(nodeId)) continue;
      const existing = scaffoldByNode.get(nodeId);
      const existingStrength = existing?.strength ?? -1;
      if (edgeStrength > existingStrength) {
        scaffoldByNode.set(nodeId, { edge: normalized, strength: edgeStrength });
      }
    }
  }

  const combined = new Map<string, SimulationEdge>();
  for (const edge of structural) {
    combined.set(edge.id, edge);
  }
  for (const entry of scaffoldByNode.values()) {
    if (!combined.has(entry.edge.id)) combined.set(entry.edge.id, entry.edge);
  }
  return [...combined.values()];
}

async function main() {
  const args = process.argv.slice(2);
  const maxNodes = Math.max(10, Math.floor(parseNumberArg(args, "max-nodes", 2500)));
  const mode = parseMode(args);
  const fixedIdsArg = parseStringArg(args, "fixed-ids");
  const structuralConfig: StructuralConfig = {
    minVotes: Math.max(0, Math.floor(parseNumberArg(args, "min-votes", DEFAULT_STRUCTURAL_MIN_VOTES))),
    minNetScore: Math.floor(parseNumberArg(args, "min-net-score", DEFAULT_STRUCTURAL_MIN_NET_SCORE)),
    edgeFloor: Math.max(0.001, parseNumberArg(args, "edge-floor", DEFAULT_STRUCTURAL_EDGE_FLOOR)),
    scaffoldEdgeCredit: Math.max(
      0.001,
      parseNumberArg(args, "scaffold-credit", DEFAULT_SCAFFOLD_EDGE_CREDIT),
    ),
    scaffoldMode: parseStringArg(args, "scaffold") === "none" ? "none" : "per-node",
  };
  const fixedIds = new Set(
    (fixedIdsArg ? fixedIdsArg.split(",") : DEFAULT_FIXED_IDS)
      .map((id) => id.trim())
      .filter(Boolean),
  );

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

  const nodeIds = new Set(nodes.map((node) => node.id));
  const fixedPresentIds = [...fixedIds].filter((id) => nodeIds.has(id));
  const simulationEdges = mode === "all"
    ? edges.map((edge) => ({
      id: edge.id,
      parentId: edge.parentId,
      childId: edge.childId,
      creditScore: edge.creditScore,
    }))
    : toStructuralEdges(edges, nodeIds, structuralConfig);
  const freeNodeIds = new Set(
    nodes
      .map((node) => node.id)
      .filter((id) => !fixedIds.has(id)),
  );

  console.log(
    `Simulating full graph: ${nodes.length} nodes, ${simulationEdges.length}/${edges.length} edges, mode=${mode}, fixed=${fixedPresentIds.length}`,
  );
  if (mode === "structural") {
    console.log(
      `Structural config: minVotes=${structuralConfig.minVotes}, minNetScore=${structuralConfig.minNetScore}, edgeFloor=${structuralConfig.edgeFloor}, scaffold=${structuralConfig.scaffoldMode}`,
    );
  }
  const positions = simulateSubgraph(
    nodes,
    simulationEdges,
    {
      baseMass: settings.BASE_MASS,
      iterations: settings.SIMULATION_ITERATIONS,
      stabilityThreshold: settings.STABILITY_THRESHOLD,
    },
    freeNodeIds,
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
