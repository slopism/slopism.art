import { simulateSubgraph, type SimulationTuning } from "../layout/simulation.js";
import { runBackboneShellLayout } from "./backbone-shell.js";
import { runBranchFlowLayout } from "./branch-flow.js";
import { runFlowRibbonLayout } from "./flow-ribbon.js";
import { computeLayoutMetrics } from "./metrics.js";
import { DEFAULT_STRUCTURAL_CONFIG, toSimulationEdges } from "./structural.js";
import type { LayoutResult, LayoutSnapshot } from "./types.js";

export interface RunLayoutLabOptions {
  algo?: "force-global" | "backbone-shell" | "branch-flow" | "flow-ribbon";
  mode: "all" | "structural";
  fixedNodeIds?: string[];
  baseMass?: number;
  iterations?: number;
  stabilityThreshold?: number;
  minVotes?: number;
  minNetScore?: number;
  edgeFloor?: number;
  scaffoldEdgeCredit?: number;
  scaffoldMode?: "none" | "per-node";
  tuning?: Partial<SimulationTuning>;
  sourceSnapshot?: string;
}

export function runLayoutLab(
  snapshot: LayoutSnapshot,
  options: RunLayoutLabOptions,
): LayoutResult {
  const algo = options.algo ?? "force-global";
  if (algo === "backbone-shell") {
    return runBackboneShellLayout(snapshot, {
      fixedNodeIds: options.fixedNodeIds ?? snapshot.fixedNodeIds,
      mode: options.mode,
      baseMass: options.baseMass ?? 1,
      iterations: options.iterations ?? 100,
      stabilityThreshold: options.stabilityThreshold ?? 0.01,
      minVotes: options.minVotes ?? DEFAULT_STRUCTURAL_CONFIG.minVotes,
      minNetScore: options.minNetScore ?? DEFAULT_STRUCTURAL_CONFIG.minNetScore,
      edgeFloor: options.edgeFloor ?? DEFAULT_STRUCTURAL_CONFIG.edgeFloor,
      scaffoldEdgeCredit:
        options.scaffoldEdgeCredit ?? DEFAULT_STRUCTURAL_CONFIG.scaffoldEdgeCredit,
      scaffoldMode: options.scaffoldMode ?? DEFAULT_STRUCTURAL_CONFIG.scaffoldMode,
      tuning: options.tuning,
      sourceSnapshot: options.sourceSnapshot,
    });
  }
  if (algo === "branch-flow") {
    return runBranchFlowLayout(snapshot, {
      fixedNodeIds: options.fixedNodeIds ?? snapshot.fixedNodeIds,
      mode: options.mode,
      baseMass: options.baseMass ?? 1,
      iterations: options.iterations ?? 100,
      stabilityThreshold: options.stabilityThreshold ?? 0.01,
      minVotes: options.minVotes ?? DEFAULT_STRUCTURAL_CONFIG.minVotes,
      minNetScore: options.minNetScore ?? DEFAULT_STRUCTURAL_CONFIG.minNetScore,
      edgeFloor: options.edgeFloor ?? DEFAULT_STRUCTURAL_CONFIG.edgeFloor,
      scaffoldEdgeCredit:
        options.scaffoldEdgeCredit ?? DEFAULT_STRUCTURAL_CONFIG.scaffoldEdgeCredit,
      scaffoldMode: options.scaffoldMode ?? DEFAULT_STRUCTURAL_CONFIG.scaffoldMode,
      sourceSnapshot: options.sourceSnapshot,
      tuning: {
        baseLinkDistance: options.tuning?.baseLinkDistance,
        minLinkDistance: options.tuning?.minLinkDistance,
        maxLinkStrength: options.tuning?.maxLinkStrength,
      },
    });
  }
  if (algo === "flow-ribbon") {
    return runFlowRibbonLayout(snapshot, {
      fixedNodeIds: options.fixedNodeIds ?? snapshot.fixedNodeIds,
      mode: options.mode,
      minVotes: options.minVotes ?? DEFAULT_STRUCTURAL_CONFIG.minVotes,
      minNetScore: options.minNetScore ?? DEFAULT_STRUCTURAL_CONFIG.minNetScore,
      edgeFloor: options.edgeFloor ?? DEFAULT_STRUCTURAL_CONFIG.edgeFloor,
      scaffoldEdgeCredit:
        options.scaffoldEdgeCredit ?? DEFAULT_STRUCTURAL_CONFIG.scaffoldEdgeCredit,
      scaffoldMode: options.scaffoldMode ?? DEFAULT_STRUCTURAL_CONFIG.scaffoldMode,
      sourceSnapshot: options.sourceSnapshot,
      tuning: {
        baseLinkDistance: options.tuning?.baseLinkDistance,
        minLinkDistance: options.tuning?.minLinkDistance,
        maxLinkStrength: options.tuning?.maxLinkStrength,
      },
    });
  }

  const nodeIds = new Set(snapshot.nodes.map((node) => node.id));
  const fixedNodeIds = new Set(options.fixedNodeIds ?? snapshot.fixedNodeIds);
  const mode = options.mode;

  const structuralConfig = {
    minVotes: options.minVotes ?? DEFAULT_STRUCTURAL_CONFIG.minVotes,
    minNetScore: options.minNetScore ?? DEFAULT_STRUCTURAL_CONFIG.minNetScore,
    edgeFloor: options.edgeFloor ?? DEFAULT_STRUCTURAL_CONFIG.edgeFloor,
    scaffoldEdgeCredit:
      options.scaffoldEdgeCredit ?? DEFAULT_STRUCTURAL_CONFIG.scaffoldEdgeCredit,
    scaffoldMode: options.scaffoldMode ?? DEFAULT_STRUCTURAL_CONFIG.scaffoldMode,
  } as const;

  const simulationEdges = toSimulationEdges(snapshot.edges, mode, nodeIds, structuralConfig);
  const freeNodeIds = new Set(
    snapshot.nodes.map((node) => node.id).filter((id) => !fixedNodeIds.has(id)),
  );

  const positions = simulateSubgraph(
    snapshot.nodes,
    simulationEdges,
    {
      baseMass: options.baseMass ?? 1,
      iterations: options.iterations ?? 100,
      stabilityThreshold: options.stabilityThreshold ?? 0.01,
      tuning: options.tuning,
    },
    freeNodeIds,
  );

  const resultNodes = snapshot.nodes.map((node) => {
    const position = positions.get(node.id);
    if (!position) {
      throw new Error(`Missing simulated position for node ${node.id}`);
    }
    return {
      id: node.id,
      x: position.x,
      y: position.y,
      z: position.z,
      fixed: fixedNodeIds.has(node.id),
    };
  });

  const activeEdgeIds = simulationEdges.map((edge) => edge.id);
  const metrics = computeLayoutMetrics(resultNodes, snapshot.edges, new Set(activeEdgeIds));

  return {
    generatedAt: new Date().toISOString(),
    sourceSnapshot: options.sourceSnapshot ?? "in-memory",
    fixedNodeIds: [...fixedNodeIds],
    nodes: resultNodes,
    edges: snapshot.edges,
    activeEdgeIds,
    metrics,
    options: {
      algo: "force-global",
      mode,
      baseMass: options.baseMass ?? 1,
      iterations: options.iterations ?? 100,
      stabilityThreshold: options.stabilityThreshold ?? 0.01,
      minVotes: structuralConfig.minVotes,
      minNetScore: structuralConfig.minNetScore,
      edgeFloor: structuralConfig.edgeFloor,
      scaffoldEdgeCredit: structuralConfig.scaffoldEdgeCredit,
      scaffoldMode: structuralConfig.scaffoldMode,
      ...(options.tuning ?? {}),
    },
  };
}
