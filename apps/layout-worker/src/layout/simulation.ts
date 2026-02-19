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
}

export interface Position {
  x: number;
  y: number;
  z: number;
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
): Map<string, Position> {
  const { simNodes, simLinks } = prepareSimData(
    nodes,
    edges,
    config.baseMass,
  );

  if (simNodes.length === 0) return new Map();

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

  // Build link force with strength proportional to creditScore
  const maxCredit = Math.max(
    0.01,
    ...simLinks.map((l) => l.creditScore),
  );

  const linkForce = forceLink<SimNode>(simLinks as any)
    .id((d: SimNode) => d.id)
    .strength((l: any) => 0.1 + 0.9 * (l.creditScore / maxCredit));

  // Repulsion: lighter nodes get pushed more
  const chargeForce = forceManyBody<SimNode>().strength(-30);

  // Gravity toward centroid
  const centerForce = forceCenter<SimNode>(cx, cy, cz).strength(0.05);

  const sim = forceSimulation<SimNode>(simNodes, 3)
    .force("link", linkForce as any)
    .force("charge", chargeForce as any)
    .force("center", centerForce as any)
    .velocityDecay(0.2)
    .alphaDecay(0.02)
    .stop();

  // Mass-proportional damping: heavy nodes settle faster (design invariant).
  // Base velocityDecay is lower (0.2); the rest comes from mass scaling.
  const MASS_DAMPING = 0.3;
  const maxMass = Math.max(1, ...simNodes.map((n) => n.mass));

  // Run iterations, check for early convergence
  for (let i = 0; i < config.iterations; i++) {
    sim.tick();

    // Apply mass-proportional damping after each tick
    for (const n of simNodes) {
      const factor = 1 - MASS_DAMPING * (n.mass / maxMass);
      n.vx = (n.vx ?? 0) * factor;
      n.vy = (n.vy ?? 0) * factor;
      n.vz = (n.vz ?? 0) * factor;
    }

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

  // Collect results
  const result = new Map<string, Position>();
  for (const n of simNodes) {
    result.set(n.id, { x: n.x, y: n.y, z: n.z });
  }
  return result;
}
