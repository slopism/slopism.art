/** Simulation node used by d3-force-3d. */
export interface SimNode {
  [key: string]: unknown;
  id: string;
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  fx?: number;
  fy?: number;
  fz?: number;
  mass: number;
}

/** Simulation link used by d3-force-3d. */
export interface SimLink {
  source: string;
  target: string;
  creditScore: number;
}

/** Input node from DB (positions may be null for new nodes). */
export interface InputNode {
  id: string;
  layoutX: number | null;
  layoutY: number | null;
  layoutZ: number | null;
}

/** Input edge from DB. */
export interface InputEdge {
  id: string;
  parentId: string;
  childId: string;
  creditScore: number;
}

const COORD_MAX = 1e4;

function isSaneCoord(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && Math.abs(value) < COORD_MAX;
}

function hasSanePosition(
  node: InputNode,
): node is InputNode & { layoutX: number; layoutY: number; layoutZ: number } {
  return (
    isSaneCoord(node.layoutX)
    && isSaneCoord(node.layoutY)
    && isSaneCoord(node.layoutZ)
  );
}

interface SeedPosition {
  x: number;
  y: number;
  z: number;
}

function hashToUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1_000_000) / 1_000_000;
}

function seededJitter(id: string, axis: "x" | "y" | "z", amp: number): number {
  return (hashToUnit(`${id}:${axis}`) - 0.5) * 2 * amp;
}

function buildColdStartSeedPositions(
  nodes: InputNode[],
  edges: InputEdge[],
): Map<string, SeedPosition> {
  const positions = new Map<string, SeedPosition>();
  const adjacency = new Map<string, Set<string>>();
  const degree = new Map<string, number>();

  for (const n of nodes) {
    adjacency.set(n.id, new Set());
    degree.set(n.id, 0);
  }

  for (const e of edges) {
    adjacency.get(e.parentId)?.add(e.childId);
    adjacency.get(e.childId)?.add(e.parentId);
    degree.set(e.parentId, (degree.get(e.parentId) ?? 0) + 1);
    degree.set(e.childId, (degree.get(e.childId) ?? 0) + 1);
  }

  const rankedIds = [...degree.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);

  const anchorCount = Math.max(3, Math.min(12, Math.floor(Math.sqrt(nodes.length) / 6)));
  const anchors = rankedIds.slice(0, anchorCount);

  // Spread anchor hubs on a sphere to seed 3D structure.
  for (let i = 0; i < anchors.length; i++) {
    const id = anchors[i];
    const theta = (i / anchors.length) * Math.PI * 2;
    const phi = Math.acos(1 - (2 * (i + 0.5)) / anchors.length);
    const r = 260 + (i % 3) * 60;
    positions.set(id, {
      x: r * Math.sin(phi) * Math.cos(theta),
      y: r * Math.sin(phi) * Math.sin(theta),
      z: r * Math.cos(phi) + seededJitter(id, "z", 30),
    });
  }

  const queue = [...anchors];
  const visited = new Set(queue);
  const step = 34;

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;
    const parent = positions.get(current);
    if (!parent) continue;

    const neighbors = [...(adjacency.get(current) ?? [])];
    for (const nb of neighbors) {
      if (visited.has(nb)) continue;
      visited.add(nb);
      queue.push(nb);

      // Direction is mostly radial from origin, plus deterministic tangent noise.
      const radialX = parent.x === 0 && parent.y === 0 ? 1 : parent.x;
      const radialY = parent.x === 0 && parent.y === 0 ? 0 : parent.y;
      const radialLen = Math.hypot(radialX, radialY) || 1;
      const ux = radialX / radialLen;
      const uy = radialY / radialLen;

      const tx = -uy;
      const ty = ux;

      const tangentMix = seededJitter(nb, "x", 0.8);
      const dirX = ux + tx * tangentMix;
      const dirY = uy + ty * tangentMix;
      const dirLen = Math.hypot(dirX, dirY) || 1;

      const zDir = (seededJitter(nb, "z", 1) > 0 ? 1 : -1);
      positions.set(nb, {
        x: parent.x + (dirX / dirLen) * step + seededJitter(nb, "x", 12),
        y: parent.y + (dirY / dirLen) * step + seededJitter(nb, "y", 12),
        z: parent.z + zDir * step * 0.4 + seededJitter(nb, "z", 12),
      });
    }
  }

  // Disconnected leftovers.
  for (const n of nodes) {
    if (positions.has(n.id)) continue;
    positions.set(n.id, {
      x: seededJitter(n.id, "x", 220),
      y: seededJitter(n.id, "y", 220),
      z: seededJitter(n.id, "z", 180),
    });
  }

  return positions;
}

/**
 * Compute mass for a node: BASE_MASS + sum(abs(creditScore)) of connected edges.
 * More edges / higher absolute credit → heavier node → resists movement.
 * Uses absolute credit so downvoted edges still add mass (connectivity matters,
 * not sentiment). Never returns below 1.
 */
export function computeMass(
  nodeId: string,
  edges: InputEdge[],
  baseMass: number,
): number {
  let score = 0;
  for (const edge of edges) {
    if (edge.parentId === nodeId || edge.childId === nodeId) {
      score += Math.abs(edge.creditScore);
    }
  }
  return Math.max(1, baseMass + score);
}

/**
 * Build simulation nodes and links from raw DB data.
 * New nodes without positions get placed near a connected parent + small random offset.
 */
export function prepareSimData(
  nodes: InputNode[],
  edges: InputEdge[],
  baseMass: number,
  freeNodeIds?: Set<string>,
): { simNodes: SimNode[]; simLinks: SimLink[] } {
  // Build a set of node IDs for filtering edges
  const nodeIds = new Set(nodes.map((n) => n.id));

  // Find a positioned node to use as anchor for unpositioned nodes
  const positioned = nodes.find((n) => hasSanePosition(n));

  const useColdStartSeed = positioned === undefined;
  const seedPositions = useColdStartSeed
    ? buildColdStartSeedPositions(nodes, edges)
    : undefined;

  const simNodes: SimNode[] = nodes.map((n) => {
    const mass = computeMass(n.id, edges, baseMass);

    if (hasSanePosition(n)) {
      const node: SimNode = { id: n.id, x: n.layoutX, y: n.layoutY, z: n.layoutZ, mass };
      // Anchor positioned neighbors: fix their position so only free (dirty) nodes move
      if (freeNodeIds && !freeNodeIds.has(n.id)) {
        node.fx = n.layoutX;
        node.fy = n.layoutY;
        node.fz = n.layoutZ;
      }
      return node;
    }

    if (seedPositions) {
      const seeded = seedPositions.get(n.id);
      if (seeded) {
        return {
          id: n.id,
          x: seeded.x,
          y: seeded.y,
          z: seeded.z,
          mass,
        };
      }
    }

    // New node: place near a connected parent or at origin + jitter
    const parentEdge = edges.find(
      (e) => e.childId === n.id && nodeIds.has(e.parentId),
    );
    const parent = parentEdge
      ? nodes.find((p) => p.id === parentEdge.parentId)
      : null;

    const jitter = () => (Math.random() - 0.5) * 10;

    if (parent && hasSanePosition(parent)) {
      return {
        id: n.id,
        x: parent.layoutX + jitter(),
        y: parent.layoutY + jitter(),
        z: parent.layoutZ + jitter(),
        mass,
      };
    }

    if (positioned) {
      return {
        id: n.id,
        x: positioned.layoutX! + jitter(),
        y: positioned.layoutY! + jitter(),
        z: positioned.layoutZ! + jitter(),
        mass,
      };
    }

    return { id: n.id, x: jitter(), y: jitter(), z: jitter(), mass };
  });

  // Only include edges where both endpoints are in the subgraph
  const simLinks: SimLink[] = edges
    .filter((e) => nodeIds.has(e.parentId) && nodeIds.has(e.childId))
    .map((e) => ({
      source: e.parentId,
      target: e.childId,
      creditScore: e.creditScore,
    }));

  return { simNodes, simLinks };
}
