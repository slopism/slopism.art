import {
  forceSimulation,
  forceLink,
  forceManyBody,
  forceCenter,
} from "d3-force-3d";

import type { InputNode, InputEdge, SimNode } from "./forces.js";
import { prepareSimData } from "./forces.js";

export interface SimulationConfig {
  baseMass: number;
  iterations: number;
  stabilityThreshold: number;
  tuning?: Partial<SimulationTuning>;
}

export interface Position {
  x: number;
  y: number;
  z: number;
}

export interface SimulationTuning {
  baseLinkDistance: number;
  minLinkDistance: number;
  baseLinkStrength: number;
  maxLinkStrength: number;
  chargeStrength: number;
  centerStrength: number;
  velocityDecay: number;
  alphaDecay: number;
  massDamping: number;
}

const SIM_COORD_MAX = 5_000;
const SIM_VELOCITY_MAX = 300;
const MIN_EFFECTIVE_CREDIT = 0.01;
const DEFAULT_TUNING: SimulationTuning = {
  baseLinkDistance: 72,
  minLinkDistance: 24,
  baseLinkStrength: 0.08,
  maxLinkStrength: 1.8,
  chargeStrength: -10,
  centerStrength: 0.04,
  velocityDecay: 0.6,
  alphaDecay: 0.02,
  massDamping: 0.15,
};

function isFiniteCoord(value: number): boolean {
  return Number.isFinite(value);
}

function clampAbs(value: number, maxAbs: number): number {
  if (value > maxAbs) return maxAbs;
  if (value < -maxAbs) return -maxAbs;
  return value;
}

function nodeHasFinitePosition(node: SimNode): boolean {
  return (
    isFiniteCoord(node.x)
    && isFiniteCoord(node.y)
    && isFiniteCoord(node.z)
  );
}

function nodeHasFiniteVelocity(node: SimNode): boolean {
  return (
    isFiniteCoord(node.vx ?? 0)
    && isFiniteCoord(node.vy ?? 0)
    && isFiniteCoord(node.vz ?? 0)
  );
}

function snapshotPositions(nodes: SimNode[]): Map<string, Position> {
  return new Map(nodes.map((node) => [node.id, { x: node.x, y: node.y, z: node.z }]));
}

export function linkStrengthForCredit(
  creditScore: number,
  maxAbsCredit: number,
  tuning: Pick<SimulationTuning, "baseLinkStrength" | "maxLinkStrength">,
): number {
  const effectiveCredit = Math.max(creditScore, MIN_EFFECTIVE_CREDIT);
  const normalized = Math.min(
    1,
    effectiveCredit / Math.max(maxAbsCredit, MIN_EFFECTIVE_CREDIT),
  );
  return tuning.baseLinkStrength
    + (tuning.maxLinkStrength - tuning.baseLinkStrength) * Math.pow(normalized, 0.6);
}

export function linkDistanceForCredit(
  creditScore: number,
  maxPositiveCredit: number,
  tuning: Pick<SimulationTuning, "baseLinkDistance" | "minLinkDistance">,
): number {
  const effectiveCredit = Math.max(creditScore, MIN_EFFECTIVE_CREDIT);
  const normalized = Math.min(
    1,
    effectiveCredit / Math.max(maxPositiveCredit, MIN_EFFECTIVE_CREDIT),
  );
  const tightenedDistance = tuning.baseLinkDistance
    - (tuning.baseLinkDistance - tuning.minLinkDistance) * Math.pow(normalized, 0.4);

  return Math.max(
    tuning.minLinkDistance,
    Math.min(tuning.baseLinkDistance, tightenedDistance),
  );
}

/**
 * Run a 3D force simulation on a subgraph.
 *
 * Forces:
 * - Edge attraction: strength proportional to creditScore
 * - Repulsion: inverse square, all-pairs
 * - Gravity: gentle pull toward centroid (0,0,0 in local coords)
 * - Damping: velocity decay proportional to mass (heavy nodes settle faster)
 *
 * Returns a map of nodeId → final {x, y, z} position.
 */
export function simulateSubgraph(
  nodes: InputNode[],
  edges: InputEdge[],
  config: SimulationConfig,
  freeNodeIds?: Set<string>,
): Map<string, Position> {
  const tuning: SimulationTuning = {
    ...DEFAULT_TUNING,
    ...config.tuning,
  };
  const { simNodes, simLinks } = prepareSimData(
    nodes,
    edges,
    config.baseMass,
    freeNodeIds,
  );

  if (simNodes.length === 0) return new Map();
  let lastGoodPositions = snapshotPositions(simNodes);

  // Compute centroid for gravity target
  let cx = 0,
    cy = 0,
    cz = 0;
  for (const n of simNodes) {
    cx += n.x;
    cy += n.y;
    cz += n.z;
  }
  cx /= simNodes.length;
  cy /= simNodes.length;
  cz /= simNodes.length;

  // Build link force with strength proportional to creditScore.
  // Negative scores stay weak, not repulsive. Positive scores also shorten
  // target distance, but never below a hard floor so strong links tighten
  // into threads instead of collapsing into overlap.
  const maxAbsCredit = Math.max(
    MIN_EFFECTIVE_CREDIT,
    ...simLinks.map((l) => Math.abs(l.creditScore)),
  );
  const maxPositiveCredit = Math.max(
    MIN_EFFECTIVE_CREDIT,
    ...simLinks.map((l) => Math.max(l.creditScore, MIN_EFFECTIVE_CREDIT)),
  );

  const linkForce = forceLink<SimNode>(simLinks as any)
    .id((d: SimNode) => d.id)
    .strength((l: any) => linkStrengthForCredit(l.creditScore, maxAbsCredit, tuning))
    .distance((l: any) => linkDistanceForCredit(l.creditScore, maxPositiveCredit, tuning));

  // Repulsion scales inversely with sqrt(mass) so heavier nodes repel less.
  const chargeForce = forceManyBody<SimNode>()
    .strength((d: any) => tuning.chargeStrength / Math.sqrt(d.mass || 1));

  // Use center force (centroid translation) to avoid spherical collapse
  // caused by per-axis gravity on large graphs.
  const centerForce = forceCenter<SimNode>(cx, cy, cz).strength(tuning.centerStrength);

  const sim = forceSimulation<SimNode>(simNodes, 3)
    .force("link", linkForce as any)
    .force("charge", chargeForce as any)
    .force("center", centerForce as any)
    .velocityDecay(tuning.velocityDecay)
    .alphaDecay(tuning.alphaDecay)
    .stop();

  // Mass-proportional damping: heavy nodes settle faster (design invariant).
  // Base velocityDecay is high (0.6); supplemental mass damping is light.
  const maxMass = Math.max(1, ...simNodes.map((n) => n.mass));

  // Run iterations, check for early convergence
  for (let i = 0; i < config.iterations; i++) {
    sim.tick();

    // Bail out immediately if simulation diverged and preserve last valid positions.
    let tickValid = true;
    for (const n of simNodes) {
      if (!nodeHasFinitePosition(n) || !nodeHasFiniteVelocity(n)) {
        tickValid = false;
        break;
      }

      n.x = clampAbs(n.x, SIM_COORD_MAX);
      n.y = clampAbs(n.y, SIM_COORD_MAX);
      n.z = clampAbs(n.z, SIM_COORD_MAX);
      n.vx = clampAbs(n.vx ?? 0, SIM_VELOCITY_MAX);
      n.vy = clampAbs(n.vy ?? 0, SIM_VELOCITY_MAX);
      n.vz = clampAbs(n.vz ?? 0, SIM_VELOCITY_MAX);
    }
    if (!tickValid) {
      return lastGoodPositions;
    }

    // Apply mass-proportional damping after each tick
    for (const n of simNodes) {
      const factor = 1 - tuning.massDamping * (n.mass / maxMass);
      n.vx = (n.vx ?? 0) * factor;
      n.vy = (n.vy ?? 0) * factor;
      n.vz = (n.vz ?? 0) * factor;
      if (!nodeHasFiniteVelocity(n)) {
        return lastGoodPositions;
      }
    }

    lastGoodPositions = snapshotPositions(simNodes);

    // Check stability: if max velocity is below threshold, stop early
    if (i > 10 && i % 10 === 0) {
      let maxV = 0;
      for (const n of simNodes) {
        const v = Math.sqrt(
          (n.vx ?? 0) ** 2 + (n.vy ?? 0) ** 2 + (n.vz ?? 0) ** 2,
        );
        if (v > maxV) maxV = v;
      }
      if (maxV < config.stabilityThreshold) break;
    }
  }

  // Clamp outlier positions: compute robust radius fence from centroid,
  // pull anything beyond fence back to the boundary (preserving direction).
  // This prevents isolated/low-degree nodes from diverging to infinity.
  if (simNodes.some((node) => !nodeHasFinitePosition(node))) {
    return lastGoodPositions;
  }
  const postCx = simNodes.reduce((s, n) => s + n.x, 0) / simNodes.length;
  const postCy = simNodes.reduce((s, n) => s + n.y, 0) / simNodes.length;
  const postCz = simNodes.reduce((s, n) => s + n.z, 0) / simNodes.length;
  if (!isFiniteCoord(postCx) || !isFiniteCoord(postCy) || !isFiniteCoord(postCz)) {
    return lastGoodPositions;
  }

  const radii = simNodes
    .map((n) => Math.sqrt(
      (n.x - postCx) ** 2 + (n.y - postCy) ** 2 + (n.z - postCz) ** 2,
    ))
    .sort((a, b) => a - b);

  const q3 = radii[Math.floor(radii.length * 0.75)] || 1;
  // Min 100 units, max 5000 absolute cap to prevent accumulating drift
  const fence = Math.min(Math.max(q3 * 4, 100), 5000);

  for (const n of simNodes) {
    const dx = n.x - postCx;
    const dy = n.y - postCy;
    const dz = n.z - postCz;
    const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!isFiniteCoord(r)) {
      return lastGoodPositions;
    }
    if (r > fence) {
      const scale = fence / r;
      n.x = postCx + dx * scale;
      n.y = postCy + dy * scale;
      n.z = postCz + dz * scale;
    }
  }

  // Collect results
  const result = new Map<string, Position>();
  for (const n of simNodes) {
    result.set(n.id, { x: n.x, y: n.y, z: n.z });
  }
  return result;
}
