import { computeLayoutMetrics } from "./metrics.js";
import { DEFAULT_STRUCTURAL_CONFIG, toSimulationEdges } from "./structural.js";
import type { LayoutResult, LayoutSnapshot } from "./types.js";

type Vec3 = { x: number; y: number; z: number };

export interface FlowRibbonOptions {
  fixedNodeIds: string[];
  mode: "all" | "structural";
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

const DEFAULT_BASE_STEP = 42;
const DEFAULT_RIBBON_WIDTH = 18;
const DEFAULT_RIBBON_THICKNESS = 6;

function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function scale(v: Vec3, factor: number): Vec3 {
  return { x: v.x * factor, y: v.y * factor, z: v.z * factor };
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

function hashToUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1_000_000) / 1_000_000;
}

function pickBasis(direction: Vec3): { u: Vec3; v: Vec3 } {
  const up = Math.abs(direction.z) < 0.85
    ? { x: 0, y: 0, z: 1 }
    : { x: 0, y: 1, z: 0 };
  const u = normalize(cross(direction, up));
  const v = normalize(cross(direction, u));
  return {
    u: norm(u) <= 1e-6 ? { x: 1, y: 0, z: 0 } : u,
    v: norm(v) <= 1e-6 ? { x: 0, y: 1, z: 0 } : v,
  };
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

function buildAssignments(allNodeIds: string[], seedNodeIds: Set<string>, adjacency: Map<string, { nodeId: string; strength: number }[]>) {
  const assignments = new Map<string, Assignment>();
  const queue: Array<Assignment & { nodeId: string }> = [];

  for (const nodeId of seedNodeIds) {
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

  for (const nodeId of allNodeIds) {
    if (!assignments.has(nodeId)) {
      assignments.set(nodeId, {
        rootId: nodeId,
        parentId: null,
        depth: 0,
        strength: 0.01,
      });
    }
  }

  return assignments;
}

function bezierPoint(t: number, p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3): Vec3 {
  const it = 1 - t;
  return {
    x: it ** 3 * p0.x + 3 * it ** 2 * t * p1.x + 3 * it * t ** 2 * p2.x + t ** 3 * p3.x,
    y: it ** 3 * p0.y + 3 * it ** 2 * t * p1.y + 3 * it * t ** 2 * p2.y + t ** 3 * p3.y,
    z: it ** 3 * p0.z + 3 * it ** 2 * t * p1.z + 3 * it * t ** 2 * p2.z + t ** 3 * p3.z,
  };
}

function bezierTangent(t: number, p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3): Vec3 {
  const it = 1 - t;
  return normalize({
    x: 3 * it ** 2 * (p1.x - p0.x) + 6 * it * t * (p2.x - p1.x) + 3 * t ** 2 * (p3.x - p2.x),
    y: 3 * it ** 2 * (p1.y - p0.y) + 6 * it * t * (p2.y - p1.y) + 3 * t ** 2 * (p3.y - p2.y),
    z: 3 * it ** 2 * (p1.z - p0.z) + 6 * it * t * (p2.z - p1.z) + 3 * t ** 2 * (p3.z - p2.z),
  });
}

export function runFlowRibbonLayout(
  snapshot: LayoutSnapshot,
  options: FlowRibbonOptions,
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
  const fixedNodeIds = new Set(options.fixedNodeIds);
  const backboneNodeIds = new Set(options.fixedNodeIds);
  for (const edge of activeEdges) {
    backboneNodeIds.add(edge.parentId);
    backboneNodeIds.add(edge.childId);
  }

  const snapshotPos = new Map<string, Vec3>();
  for (const node of snapshot.nodes) {
    if (node.layoutX === null || node.layoutY === null || node.layoutZ === null) continue;
    snapshotPos.set(node.id, { x: node.layoutX, y: node.layoutY, z: node.layoutZ });
  }
  const fixedPos = new Map<string, Vec3>();
  for (const id of options.fixedNodeIds) {
    const p = snapshotPos.get(id);
    if (p) fixedPos.set(id, p);
  }
  const centroid = fixedPos.size > 0 ? mean([...fixedPos.values()]) : { x: 0, y: 0, z: 0 };

  const activeAdjacency = buildAdjacency(activeEdges);
  const components = connectedComponents(backboneNodeIds, activeAdjacency);
  const componentRoots = components.map((component) => {
    const anchored = component.find((id) => fixedNodeIds.has(id));
    if (anchored) return anchored;
    return [...component].sort(
      (a, b) => (activeAdjacency.get(b)?.length ?? 0) - (activeAdjacency.get(a)?.length ?? 0),
    )[0];
  });

  const allAdjacency = new Map<string, { nodeId: string; strength: number }[]>();
  for (const node of snapshot.nodes) {
    allAdjacency.set(node.id, []);
  }
  for (const edge of snapshot.edges) {
    const strength = Math.max(edge.creditScore, 0.01);
    allAdjacency.get(edge.parentId)?.push({ nodeId: edge.childId, strength });
    allAdjacency.get(edge.childId)?.push({ nodeId: edge.parentId, strength });
  }

  const assignments = buildAssignments(
    snapshot.nodes.map((node) => node.id),
    new Set(componentRoots),
    allAdjacency,
  );
  const positions = new Map<string, Vec3>(fixedPos);
  const childrenByParent = new Map<string, string[]>();
  for (const [nodeId, assignment] of assignments) {
    if (!assignment.parentId) continue;
    childrenByParent.set(assignment.parentId, [...(childrenByParent.get(assignment.parentId) ?? []), nodeId]);
  }

  const span = 180 + componentRoots.length * 35;
  const p0 = add(centroid, { x: -span, y: -20, z: -80 });
  const p1 = add(centroid, { x: -span * 0.25, y: span * 0.55, z: 80 });
  const p2 = add(centroid, { x: span * 0.35, y: -span * 0.45, z: -60 });
  const p3 = add(centroid, { x: span, y: 15, z: 90 });

  componentRoots.forEach((rootId, index) => {
    if (positions.has(rootId)) return;
    const t = componentRoots.length <= 1 ? 0.5 : index / (componentRoots.length - 1);
    const position = bezierPoint(t, p0, p1, p2, p3);
    const tangent = bezierTangent(t, p0, p1, p2, p3);
    const { u, v } = pickBasis(tangent);
    const lift = (hashToUnit(`${rootId}:lift`) - 0.5) * 40;
    positions.set(rootId, add(position, add(scale(u, lift), scale(v, lift * 0.2))));
  });

  const baseStep = options.tuning?.baseLinkDistance ?? DEFAULT_BASE_STEP;
  const ribbonWidth = Math.max(DEFAULT_RIBBON_WIDTH, (options.tuning?.maxLinkStrength ?? 1.2) * 12);
  const ribbonThickness = options.tuning?.minLinkDistance ?? DEFAULT_RIBBON_THICKNESS;

  const ordered = snapshot.nodes
    .map((node) => ({ node, assignment: assignments.get(node.id) }))
    .sort((a, b) => (a.assignment?.depth ?? 0) - (b.assignment?.depth ?? 0));

  for (const entry of ordered) {
    const assignment = entry.assignment;
    if (!assignment || positions.has(entry.node.id)) continue;

    const parentId = assignment.parentId ?? assignment.rootId;
    const parentPos = positions.get(parentId);
    const rootPos = positions.get(assignment.rootId);
    if (!parentPos || !rootPos) continue;

    const grandParentPos = assignment.parentId
      ? positions.get(assignments.get(assignment.parentId)?.parentId ?? assignment.rootId) ?? rootPos
      : rootPos;

    let tangent = normalize(sub(parentPos, grandParentPos));
    if (norm(tangent) <= 1e-6) {
      tangent = normalize(sub(parentPos, centroid));
    }
    if (norm(tangent) <= 1e-6) {
      tangent = { x: 1, y: 0, z: 0 };
    }

    const toCenter = normalize(sub(parentPos, centroid));
    const { u, v } = pickBasis(tangent);
    const siblingIndex = (childrenByParent.get(parentId) ?? []).sort().indexOf(entry.node.id);
    const siblingCount = Math.max(1, (childrenByParent.get(parentId) ?? []).length);
    const spread = (siblingIndex - (siblingCount - 1) / 2) / Math.max(1, siblingCount);
    const phase = assignment.depth * 0.45 + hashToUnit(`${entry.node.id}:phase`) * Math.PI * 2;
    const curl = add(scale(u, Math.sin(phase) * 0.7), scale(v, Math.cos(phase) * 0.25));
    const drift = normalize(add(scale(tangent, 0.7), add(scale(curl, 0.7), scale(toCenter, -0.15))));
    const step = baseStep * (0.7 + Math.min(1.2, assignment.strength / 10));
    const basePos = add(parentPos, scale(drift, step));

    const ribbonPhase = assignment.depth * 0.35 + hashToUnit(`${entry.node.id}:ribbon`) * Math.PI * 2;
    const ribbonOffset = add(
      scale(u, Math.sin(ribbonPhase + spread) * ribbonWidth),
      scale(v, Math.cos(ribbonPhase) * ribbonThickness),
    );
    const membranePull = scale(normalize(sub(rootPos, centroid)), spread * ribbonWidth * 0.35);
    positions.set(entry.node.id, add(basePos, add(ribbonOffset, membranePull)));
  }

  for (const node of snapshot.nodes) {
    if (positions.has(node.id)) continue;
    positions.set(node.id, add(centroid, {
      x: (hashToUnit(`${node.id}:x`) - 0.5) * 120,
      y: (hashToUnit(`${node.id}:y`) - 0.5) * 60,
      z: (hashToUnit(`${node.id}:z`) - 0.5) * 90,
    }));
  }

  const resultNodes = snapshot.nodes.map((node) => {
    const position = positions.get(node.id);
    if (!position) throw new Error(`Missing flow-ribbon position for node ${node.id}`);
    return {
      id: node.id,
      x: position.x,
      y: position.y,
      z: position.z,
      fixed: fixedNodeIds.has(node.id),
    };
  });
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
      algo: "flow-ribbon",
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
