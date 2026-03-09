import { simulateSubgraph, type SimulationTuning } from "../layout/simulation.js";
import { computeLayoutMetrics } from "./metrics.js";
import { DEFAULT_STRUCTURAL_CONFIG, toSimulationEdges } from "./structural.js";
import type { LayoutResult, LayoutSnapshot } from "./types.js";

type Vec3 = { x: number; y: number; z: number };

export interface BackboneShellOptions {
  fixedNodeIds: string[];
  mode: "all" | "structural";
  baseMass: number;
  iterations: number;
  stabilityThreshold: number;
  minVotes: number;
  minNetScore: number;
  edgeFloor: number;
  scaffoldEdgeCredit: number;
  scaffoldMode: "none" | "per-node";
  tuning?: Partial<SimulationTuning>;
  sourceSnapshot?: string;
}

type Assignment = {
  anchorId: string;
  parentId: string | null;
  depth: number;
  strength: number;
};

const MIN_EDGE_SIGNAL = 0.01;
const LONGITUDINAL_STEP = 32;
const LATERAL_BASE = 12;
const LATERAL_STEP = 14;

function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function scale(v: Vec3, factor: number): Vec3 {
  return { x: v.x * factor, y: v.y * factor, z: v.z * factor };
}

function norm(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

function normalize(v: Vec3): Vec3 {
  const length = norm(v);
  if (length <= 1e-6) return { x: 0, y: 0, z: 0 };
  return scale(v, 1 / length);
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function mean(vectors: Vec3[]): Vec3 {
  if (vectors.length === 0) return { x: 0, y: 0, z: 0 };
  return scale(
    vectors.reduce((acc, value) => add(acc, value), { x: 0, y: 0, z: 0 }),
    1 / vectors.length,
  );
}

function hashToUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1_000_000) / 1_000_000;
}

function pickBasis(direction: Vec3): { u: Vec3; v: Vec3 } {
  const base = Math.abs(direction.z) < 0.8
    ? { x: 0, y: 0, z: 1 }
    : { x: 0, y: 1, z: 0 };
  const u = normalize(cross(direction, base));
  const v = normalize(cross(direction, u));
  return {
    u: norm(u) <= 1e-6 ? { x: 1, y: 0, z: 0 } : u,
    v: norm(v) <= 1e-6 ? { x: 0, y: 1, z: 0 } : v,
  };
}

function computeCentroid(positions: Map<string, Vec3>, ids: Iterable<string>): Vec3 {
  const vectors: Vec3[] = [];
  for (const id of ids) {
    const position = positions.get(id);
    if (position) vectors.push(position);
  }
  return mean(vectors);
}

function buildAdjacency(snapshot: LayoutSnapshot) {
  const adjacency = new Map<string, { nodeId: string; edgeId: string; strength: number }[]>();
  for (const node of snapshot.nodes) {
    adjacency.set(node.id, []);
  }
  for (const edge of snapshot.edges) {
    const strength = Math.max(edge.creditScore, MIN_EDGE_SIGNAL);
    adjacency.get(edge.parentId)?.push({ nodeId: edge.childId, edgeId: edge.id, strength });
    adjacency.get(edge.childId)?.push({ nodeId: edge.parentId, edgeId: edge.id, strength });
  }
  return adjacency;
}

function assignNodesToBackbone(
  snapshot: LayoutSnapshot,
  backboneNodeIds: Set<string>,
): Map<string, Assignment> {
  const adjacency = buildAdjacency(snapshot);
  const assignments = new Map<string, Assignment>();
  const queue: Array<Assignment & { nodeId: string }> = [];

  for (const nodeId of backboneNodeIds) {
    const base = {
      nodeId,
      anchorId: nodeId,
      parentId: null,
      depth: 0,
      strength: Number.POSITIVE_INFINITY,
    };
    assignments.set(nodeId, base);
    queue.push(base);
  }

  while (queue.length > 0) {
    queue.sort((a, b) => b.strength - a.strength || a.depth - b.depth);
    const current = queue.shift();
    if (!current) break;

    for (const neighbor of adjacency.get(current.nodeId) ?? []) {
      const candidateStrength = Math.min(current.strength, neighbor.strength);
      const existing = assignments.get(neighbor.nodeId);
      const shouldReplace = !existing
        || candidateStrength > existing.strength
        || (
          Math.abs(candidateStrength - existing.strength) < 1e-6
          && current.depth + 1 < existing.depth
        );
      if (!shouldReplace) continue;

      const next = {
        nodeId: neighbor.nodeId,
        anchorId: current.anchorId,
        parentId: current.nodeId,
        depth: current.depth + 1,
        strength: candidateStrength,
      };
      assignments.set(neighbor.nodeId, next);
      queue.push(next);
    }
  }

  return assignments;
}

function computeBackboneDirections(
  positions: Map<string, Vec3>,
  activeEdges: ReturnType<typeof toSimulationEdges>,
  backboneCentroid: Vec3,
): Map<string, Vec3> {
  const neighbors = new Map<string, Vec3[]>();
  for (const edge of activeEdges) {
    const source = positions.get(edge.parentId);
    const target = positions.get(edge.childId);
    if (!source || !target) continue;
    neighbors.set(edge.parentId, [...(neighbors.get(edge.parentId) ?? []), normalize(sub(target, source))]);
    neighbors.set(edge.childId, [...(neighbors.get(edge.childId) ?? []), normalize(sub(source, target))]);
  }

  const directions = new Map<string, Vec3>();
  for (const [nodeId, position] of positions) {
    const neighborDirs = neighbors.get(nodeId) ?? [];
    const averaged = normalize(mean(neighborDirs));
    if (norm(averaged) > 1e-6) {
      directions.set(nodeId, averaged);
      continue;
    }
    const radial = normalize(sub(position, backboneCentroid));
    directions.set(nodeId, norm(radial) > 1e-6 ? radial : { x: 1, y: 0, z: 0 });
  }
  return directions;
}

function maybeBlendTowardPlacedNeighbors(
  nodeId: string,
  position: Vec3,
  adjacency: Map<string, { nodeId: string; edgeId: string; strength: number }[]>,
  placed: Map<string, Vec3>,
): Vec3 {
  const neighbors = (adjacency.get(nodeId) ?? [])
    .map((entry) => placed.get(entry.nodeId))
    .filter((value): value is Vec3 => value !== undefined);
  if (neighbors.length === 0) return position;
  const centroid = mean(neighbors);
  return add(scale(position, 0.75), scale(centroid, 0.25));
}

export function runBackboneShellLayout(
  snapshot: LayoutSnapshot,
  options: BackboneShellOptions,
): LayoutResult {
  const nodeIds = new Set(snapshot.nodes.map((node) => node.id));
  const structuralConfig = {
    minVotes: options.minVotes ?? DEFAULT_STRUCTURAL_CONFIG.minVotes,
    minNetScore: options.minNetScore ?? DEFAULT_STRUCTURAL_CONFIG.minNetScore,
    edgeFloor: options.edgeFloor ?? DEFAULT_STRUCTURAL_CONFIG.edgeFloor,
    scaffoldEdgeCredit: options.scaffoldEdgeCredit ?? DEFAULT_STRUCTURAL_CONFIG.scaffoldEdgeCredit,
    scaffoldMode: options.scaffoldMode ?? DEFAULT_STRUCTURAL_CONFIG.scaffoldMode,
  };
  const activeEdges = toSimulationEdges(snapshot.edges, options.mode, nodeIds, structuralConfig);
  const activeEdgeIds = new Set(activeEdges.map((edge) => edge.id));
  const backboneNodeIds = new Set(options.fixedNodeIds);
  for (const edge of activeEdges) {
    backboneNodeIds.add(edge.parentId);
    backboneNodeIds.add(edge.childId);
  }

  const backboneNodes = snapshot.nodes.filter((node) => backboneNodeIds.has(node.id));
  const backbonePositions = simulateSubgraph(
    backboneNodes,
    activeEdges,
    {
      baseMass: options.baseMass,
      iterations: options.iterations,
      stabilityThreshold: options.stabilityThreshold,
      tuning: options.tuning,
    },
    new Set(backboneNodes.map((node) => node.id).filter((id) => !options.fixedNodeIds.includes(id))),
  );

  const placed = new Map<string, Vec3>();
  for (const [nodeId, position] of backbonePositions.entries()) {
    placed.set(nodeId, position);
  }

  const assignments = assignNodesToBackbone(snapshot, backboneNodeIds);
  const adjacency = buildAdjacency(snapshot);
  const backboneCentroid = computeCentroid(backbonePositions, backboneNodeIds);
  const backboneDirections = computeBackboneDirections(backbonePositions, activeEdges, backboneCentroid);

  const deferred = snapshot.nodes
    .map((node) => ({
      node,
      assignment: assignments.get(node.id),
    }))
    .filter((entry) => entry.assignment && !backboneNodeIds.has(entry.node.id))
    .sort((a, b) => {
      const depthDiff = (a.assignment?.depth ?? 0) - (b.assignment?.depth ?? 0);
      if (depthDiff !== 0) return depthDiff;
      return a.node.id.localeCompare(b.node.id);
    });

  for (const entry of deferred) {
    const assignment = entry.assignment;
    if (!assignment) continue;

    const parentId = assignment.parentId ?? assignment.anchorId;
    const parentPosition = placed.get(parentId) ?? placed.get(assignment.anchorId);
    const anchorPosition = placed.get(assignment.anchorId);
    if (!parentPosition || !anchorPosition) continue;

    const parentAssignment = assignment.parentId ? assignments.get(assignment.parentId) : null;
    const grandParentId = parentAssignment?.parentId ?? assignment.anchorId;
    const grandParentPosition = placed.get(grandParentId) ?? anchorPosition;

    let direction = normalize(sub(parentPosition, grandParentPosition));
    if (norm(direction) <= 1e-6) {
      direction = backboneDirections.get(assignment.anchorId) ?? normalize(sub(anchorPosition, backboneCentroid));
    }
    if (norm(direction) <= 1e-6) {
      direction = { x: 1, y: 0, z: 0 };
    }

    const { u, v } = pickBasis(direction);
    const angle = hashToUnit(`${entry.node.id}:angle`) * Math.PI * 2;
    const phase = hashToUnit(`${entry.node.id}:phase`) * 2 - 1;
    const longitudinal = LONGITUDINAL_STEP * (0.8 + 0.4 * phase);
    const lateral = LATERAL_BASE + assignment.depth * LATERAL_STEP;
    const arcOffset = add(
      scale(u, Math.cos(angle) * lateral),
      scale(v, Math.sin(angle) * lateral),
    );
    let position = add(parentPosition, add(scale(direction, longitudinal), arcOffset));

    const rootVector = normalize(sub(anchorPosition, backboneCentroid));
    if (norm(rootVector) > 1e-6 && dot(direction, rootVector) < 0) {
      position = add(position, scale(rootVector, LATERAL_STEP * 0.5));
    }

    position = maybeBlendTowardPlacedNeighbors(entry.node.id, position, adjacency, placed);
    placed.set(entry.node.id, position);
  }

  for (const node of snapshot.nodes) {
    if (placed.has(node.id)) continue;
    const theta = hashToUnit(`${node.id}:theta`) * Math.PI * 2;
    const phi = hashToUnit(`${node.id}:phi`) * Math.PI;
    const r = 180 + hashToUnit(`${node.id}:r`) * 120;
    placed.set(node.id, {
      x: backboneCentroid.x + r * Math.sin(phi) * Math.cos(theta),
      y: backboneCentroid.y + r * Math.sin(phi) * Math.sin(theta),
      z: backboneCentroid.z + r * Math.cos(phi),
    });
  }

  const resultNodes = snapshot.nodes.map((node) => {
    const position = placed.get(node.id);
    if (!position) {
      throw new Error(`Missing staged position for node ${node.id}`);
    }
    return {
      id: node.id,
      x: position.x,
      y: position.y,
      z: position.z,
      fixed: options.fixedNodeIds.includes(node.id),
    };
  });

  const metrics = computeLayoutMetrics(resultNodes, snapshot.edges, activeEdgeIds);

  return {
    generatedAt: new Date().toISOString(),
    sourceSnapshot: options.sourceSnapshot ?? "in-memory",
    fixedNodeIds: [...options.fixedNodeIds],
    nodes: resultNodes,
    edges: snapshot.edges,
    activeEdgeIds: [...activeEdgeIds],
    metrics,
    options: {
      algo: "backbone-shell",
      mode: options.mode,
      baseMass: options.baseMass,
      iterations: options.iterations,
      stabilityThreshold: options.stabilityThreshold,
      minVotes: structuralConfig.minVotes,
      minNetScore: structuralConfig.minNetScore,
      edgeFloor: structuralConfig.edgeFloor,
      scaffoldEdgeCredit: structuralConfig.scaffoldEdgeCredit,
      scaffoldMode: structuralConfig.scaffoldMode,
      ...(options.tuning ?? {}),
    },
  };
}
