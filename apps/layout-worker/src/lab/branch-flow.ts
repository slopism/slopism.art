import { computeLayoutMetrics } from "./metrics.js";
import { DEFAULT_STRUCTURAL_CONFIG, toSimulationEdges } from "./structural.js";
import type { LayoutResult, LayoutSnapshot } from "./types.js";

type Vec3 = { x: number; y: number; z: number };

export interface BranchFlowOptions {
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
  sourceSnapshot?: string;
  tuning?: {
    baseLinkDistance?: number;
    minLinkDistance?: number;
    maxLinkStrength?: number;
  };
}

type ActiveEdge = ReturnType<typeof toSimulationEdges>[number];
type Assignment = {
  rootId: string;
  parentId: string | null;
  depth: number;
  strength: number;
};

const DEFAULT_BASE_STEP = 40;
const DEFAULT_SATELLITE_STEP = 20;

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

function mean(vectors: Vec3[]): Vec3 {
  if (vectors.length === 0) return { x: 0, y: 0, z: 0 };
  return scale(
    vectors.reduce((acc, value) => add(acc, value), { x: 0, y: 0, z: 0 }),
    1 / vectors.length,
  );
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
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
  const base = Math.abs(direction.z) < 0.85
    ? { x: 0, y: 0, z: 1 }
    : { x: 0, y: 1, z: 0 };
  const u = normalize(cross(direction, base));
  const v = normalize(cross(direction, u));
  return {
    u: norm(u) <= 1e-6 ? { x: 1, y: 0, z: 0 } : u,
    v: norm(v) <= 1e-6 ? { x: 0, y: 1, z: 0 } : v,
  };
}

function computeCentroid(positions: Map<string, Vec3>): Vec3 {
  return mean([...positions.values()]);
}

function buildAdjacency(edges: ActiveEdge[]): Map<string, { nodeId: string; strength: number }[]> {
  const adjacency = new Map<string, { nodeId: string; strength: number }[]>();
  for (const edge of edges) {
    const strength = Math.max(edge.creditScore, 0.01);
    adjacency.set(edge.parentId, [...(adjacency.get(edge.parentId) ?? []), { nodeId: edge.childId, strength }]);
    adjacency.set(edge.childId, [...(adjacency.get(edge.childId) ?? []), { nodeId: edge.parentId, strength }]);
  }
  return adjacency;
}

function connectedComponents(nodeIds: Set<string>, adjacency: Map<string, { nodeId: string; strength: number }[]>) {
  const remaining = new Set(nodeIds);
  const components: string[][] = [];

  while (remaining.size > 0) {
    const start = remaining.values().next().value as string;
    const queue = [start];
    const component: string[] = [];
    remaining.delete(start);

    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) break;
      component.push(current);

      for (const neighbor of adjacency.get(current) ?? []) {
        if (!remaining.has(neighbor.nodeId)) continue;
        remaining.delete(neighbor.nodeId);
        queue.push(neighbor.nodeId);
      }
    }

    components.push(component);
  }

  return components;
}

function buildBackboneAssignments(
  backboneNodeIds: Set<string>,
  activeEdges: ActiveEdge[],
  fixedNodeIds: Set<string>,
): Map<string, Assignment> {
  const adjacency = buildAdjacency(activeEdges);
  const assignments = new Map<string, Assignment>();
  const queue: Array<Assignment & { nodeId: string }> = [];

  const components = connectedComponents(backboneNodeIds, adjacency);
  const componentRoots: string[] = [];

  for (const component of components) {
    const anchored = component.find((id) => fixedNodeIds.has(id));
    if (anchored) {
      componentRoots.push(anchored);
      continue;
    }

    const ranked = [...component].sort(
      (a, b) => (adjacency.get(b)?.length ?? 0) - (adjacency.get(a)?.length ?? 0) || a.localeCompare(b),
    );
    componentRoots.push(ranked[0]);
  }

  for (const rootId of componentRoots) {
    const base = {
      nodeId: rootId,
      rootId,
      parentId: null,
      depth: 0,
      strength: Number.POSITIVE_INFINITY,
    };
    assignments.set(rootId, base);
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
        rootId: current.rootId,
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

function buildAllAssignments(snapshot: LayoutSnapshot, backboneNodeIds: Set<string>): Map<string, Assignment> {
  const adjacency = new Map<string, { nodeId: string; strength: number }[]>();
  for (const node of snapshot.nodes) {
    adjacency.set(node.id, []);
  }
  for (const edge of snapshot.edges) {
    const strength = Math.max(edge.creditScore, 0.01);
    adjacency.get(edge.parentId)?.push({ nodeId: edge.childId, strength });
    adjacency.get(edge.childId)?.push({ nodeId: edge.parentId, strength });
  }

  const assignments = new Map<string, Assignment>();
  const queue: Array<Assignment & { nodeId: string }> = [];
  for (const nodeId of backboneNodeIds) {
    const base = {
      nodeId,
      rootId: nodeId,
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
        rootId: current.rootId,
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

function initialRootPosition(
  rootId: string,
  fixedPositions: Map<string, Vec3>,
  componentIndex: number,
  componentCount: number,
  centroid: Vec3,
): Vec3 {
  const fixed = fixedPositions.get(rootId);
  if (fixed) return fixed;

  const theta = ((componentIndex + 1) / (componentCount + 1)) * Math.PI * 2;
  const radius = 120 + (componentIndex % 3) * 40;
  return {
    x: centroid.x + Math.cos(theta) * radius,
    y: centroid.y + Math.sin(theta) * radius,
    z: centroid.z + (hashToUnit(`${rootId}:z`) - 0.5) * 80,
  };
}

function placeChildren(
  nodeId: string,
  positions: Map<string, Vec3>,
  childrenByParent: Map<string, string[]>,
  assignments: Map<string, Assignment>,
  centroid: Vec3,
  baseStep: number,
  branchSpread: number,
) {
  const parentPosition = positions.get(nodeId);
  if (!parentPosition) return;

  const children = (childrenByParent.get(nodeId) ?? []).sort();
  const parentAssignment = assignments.get(nodeId);
  const grandParentPosition = parentAssignment?.parentId
    ? positions.get(parentAssignment.parentId) ?? centroid
    : centroid;
  let parentDirection = normalize(sub(parentPosition, grandParentPosition));
  if (norm(parentDirection) <= 1e-6) {
    parentDirection = normalize(sub(parentPosition, centroid));
  }
  if (norm(parentDirection) <= 1e-6) {
    parentDirection = { x: 1, y: 0, z: 0 };
  }
  const { u, v } = pickBasis(parentDirection);

  children.forEach((childId, index) => {
    if (positions.has(childId)) {
      placeChildren(childId, positions, childrenByParent, assignments, centroid, baseStep, branchSpread);
      return;
    }

    const assignment = assignments.get(childId);
    if (!assignment) return;
    const siblingCenter = (children.length - 1) / 2;
    const angleBase = (index - siblingCenter) * branchSpread;
    const wobble = (hashToUnit(`${childId}:angle`) - 0.5) * branchSpread * 0.6;
    const bend = angleBase + wobble;
    const twist = (hashToUnit(`${childId}:twist`) - 0.5) * branchSpread;

    let direction = normalize(
      add(
        parentDirection,
        add(scale(u, bend), scale(v, twist)),
      ),
    );
    if (norm(direction) <= 1e-6) {
      direction = parentDirection;
    }

    const radial = normalize(sub(parentPosition, centroid));
    if (norm(radial) > 1e-6) {
      direction = normalize(add(scale(direction, 0.8), scale(radial, 0.2)));
    }

    const step = baseStep * (0.8 + Math.min(1.4, assignment.strength / 12));
    const position = add(parentPosition, scale(direction, step));
    positions.set(childId, position);
    placeChildren(childId, positions, childrenByParent, assignments, centroid, baseStep, branchSpread);
  });
}

export function runBranchFlowLayout(
  snapshot: LayoutSnapshot,
  options: BranchFlowOptions,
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
  const fixedNodeIds = new Set(options.fixedNodeIds);
  const backboneNodeIds = new Set(options.fixedNodeIds);
  for (const edge of activeEdges) {
    backboneNodeIds.add(edge.parentId);
    backboneNodeIds.add(edge.childId);
  }

  const snapshotPositionMap = new Map<string, Vec3>();
  for (const node of snapshot.nodes) {
    if (node.layoutX === null || node.layoutY === null || node.layoutZ === null) continue;
    snapshotPositionMap.set(node.id, {
      x: node.layoutX,
      y: node.layoutY,
      z: node.layoutZ,
    });
  }

  const fixedPositions = new Map<string, Vec3>();
  for (const id of options.fixedNodeIds) {
    const position = snapshotPositionMap.get(id);
    if (position) fixedPositions.set(id, position);
  }
  const centroid = fixedPositions.size > 0 ? computeCentroid(fixedPositions) : { x: 0, y: 0, z: 0 };

  const backboneAssignments = buildBackboneAssignments(backboneNodeIds, activeEdges, fixedNodeIds);
  const childrenByParent = new Map<string, string[]>();
  for (const [nodeId, assignment] of backboneAssignments) {
    if (!assignment.parentId) continue;
    childrenByParent.set(assignment.parentId, [...(childrenByParent.get(assignment.parentId) ?? []), nodeId]);
  }

  const positions = new Map<string, Vec3>(fixedPositions);
  const rootIds = [...new Set([...backboneAssignments.values()].map((assignment) => assignment.rootId))];
  rootIds.forEach((rootId, index) => {
    if (!positions.has(rootId)) {
      positions.set(rootId, initialRootPosition(rootId, fixedPositions, index, rootIds.length, centroid));
    }
  });

  const baseStep = options.tuning?.baseLinkDistance ?? DEFAULT_BASE_STEP;
  const branchSpread = Math.max(0.12, Math.min(0.7, (options.tuning?.maxLinkStrength ?? 1.2) / 8));
  for (const rootId of rootIds) {
    placeChildren(rootId, positions, childrenByParent, backboneAssignments, centroid, baseStep, branchSpread);
  }

  const allAssignments = buildAllAssignments(snapshot, backboneNodeIds);
  const satelliteStep = options.tuning?.minLinkDistance ?? DEFAULT_SATELLITE_STEP;
  const deferred = snapshot.nodes
    .filter((node) => !backboneNodeIds.has(node.id))
    .sort((a, b) => (allAssignments.get(a.id)?.depth ?? 0) - (allAssignments.get(b.id)?.depth ?? 0));

  for (const node of deferred) {
    const assignment = allAssignments.get(node.id);
    if (!assignment) continue;
    const parentId = assignment.parentId ?? assignment.rootId;
    const parentPosition = positions.get(parentId);
    const anchorPosition = positions.get(assignment.rootId);
    if (!parentPosition || !anchorPosition) continue;

    let parentDirection = normalize(sub(parentPosition, anchorPosition));
    if (norm(parentDirection) <= 1e-6) {
      parentDirection = normalize(sub(parentPosition, centroid));
    }
    if (norm(parentDirection) <= 1e-6) {
      parentDirection = { x: 1, y: 0, z: 0 };
    }
    const { u, v } = pickBasis(parentDirection);
    const angle = hashToUnit(`${node.id}:sat-angle`) * Math.PI * 2;
    const ring = satelliteStep * (0.7 + assignment.depth * 0.35);
    const offset = add(
      scale(u, Math.cos(angle) * ring),
      scale(v, Math.sin(angle) * ring),
    );
    const outward = scale(parentDirection, satelliteStep * 0.45);
    positions.set(node.id, add(parentPosition, add(outward, offset)));
  }

  for (const node of snapshot.nodes) {
    if (positions.has(node.id)) continue;
    positions.set(node.id, {
      x: centroid.x + (hashToUnit(`${node.id}:x`) - 0.5) * 80,
      y: centroid.y + (hashToUnit(`${node.id}:y`) - 0.5) * 80,
      z: centroid.z + (hashToUnit(`${node.id}:z`) - 0.5) * 80,
    });
  }

  const resultNodes = snapshot.nodes.map((node) => {
    const position = positions.get(node.id);
    if (!position) {
      throw new Error(`Missing branch-flow position for node ${node.id}`);
    }
    return {
      id: node.id,
      x: position.x,
      y: position.y,
      z: position.z,
      fixed: fixedNodeIds.has(node.id),
    };
  });
  const activeEdgeIds = new Set(activeEdges.map((edge) => edge.id));
  const metrics = computeLayoutMetrics(resultNodes, snapshot.edges, activeEdgeIds);

  return {
    generatedAt: new Date().toISOString(),
    sourceSnapshot: options.sourceSnapshot ?? "in-memory",
    fixedNodeIds: [...fixedNodeIds],
    nodes: resultNodes,
    edges: snapshot.edges,
    activeEdgeIds: [...activeEdgeIds],
    metrics,
    options: {
      algo: "branch-flow",
      mode: options.mode,
      minVotes: structuralConfig.minVotes,
      minNetScore: structuralConfig.minNetScore,
      edgeFloor: structuralConfig.edgeFloor,
      scaffoldEdgeCredit: structuralConfig.scaffoldEdgeCredit,
      scaffoldMode: structuralConfig.scaffoldMode,
      ...(options.tuning ?? {}),
    },
  };
}
