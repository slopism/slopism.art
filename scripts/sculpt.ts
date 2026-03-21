/**
 * Sculpture generator: produce spiral galaxy variants from the full graph.
 *
 * Usage:
 *   npx tsx scripts/sculpt.ts                # Generate sculptures.json
 *   npx tsx scripts/sculpt.ts --commit=3     # Commit variant 3 to DB (prune non-kept nodes)
 */
import { readFile, writeFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { prisma } from "@slopism/db";
import { existsSync } from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = path.join(__dirname, "..", "apps", "site", "public", "sculptures.json");

type SculptParams = {
  armCount: number;
  spiralRate: number;
  armWidth: number;
  zTilt: number;
  coreRadius: number;
  qualityWeight: number;
  threshold: number;
  seed: number[];
};

type SculptureVariant = {
  id: number;
  name: string;
  params: SculptParams;
  keep: number[];
};

type SculptureOutput = {
  positions: [number, number, number][];
  nodeIds: string[];
  edges: [number, number][];
  variants: SculptureVariant[];
};

// ---------------------------------------------------------------------------
// Material resistance types
// ---------------------------------------------------------------------------

type MaterialData = {
  nodeHardness: Float64Array;     // per-node hardness [0,1]
  edgeCohesion: Float64Array;     // per-edge cohesion (parallel to edgeIndices)
  chainHeatRaw: Float64Array;     // raw chain heat per node
  degreeRaw: Uint16Array;         // degree per node
  isArticulation: Uint8Array;     // 1 if articulation point
  voiceRarity: Float64Array;      // 1/count of agent's nodes
};

type ResistanceParams = {
  lambdaShape: number;    // sculptor's stubbornness (0.1=material wins, 10=geometry wins)
  chainHeatW: number;     // weight for chain quality signal
  faultLineStr: number;   // how aggressively to follow fault lines
  maxDeviation: number;   // max distance outside shape a kept node can be
};

// ---------------------------------------------------------------------------
// Spatial math
// ---------------------------------------------------------------------------

function wrapAngle(a: number): number {
  let v = a % (2 * Math.PI);
  if (v > Math.PI) v -= 2 * Math.PI;
  if (v < -Math.PI) v += 2 * Math.PI;
  return Math.abs(v);
}

function computeCentroid(positions: [number, number, number][]): [number, number, number] {
  let cx = 0, cy = 0, cz = 0;
  for (const [x, y, z] of positions) { cx += x; cy += y; cz += z; }
  const n = positions.length || 1;
  return [cx / n, cy / n, cz / n];
}

// ---------------------------------------------------------------------------
// Sculpting: spiral galaxy filter
// ---------------------------------------------------------------------------

function sculpt(
  positions: [number, number, number][],
  centroid: [number, number, number],
  retentionScores: number[],
  params: SculptParams,
): number[] {
  const [cx, cy, cz] = centroid;
  let maxR = 0;
  for (const [x, y, _z] of positions) {
    const r = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
    if (r > maxR) maxR = r;
  }
  if (maxR === 0) maxR = 1;

  const keep: number[] = [];
  for (let i = 0; i < positions.length; i++) {
    const [x, y, z] = positions[i];
    const dx = x - cx, dy = y - cy, dz = z - cz;
    const r = Math.sqrt(dx * dx + dy * dy) / maxR;
    const theta = Math.atan2(dy, dx);

    // Hard core: inside core radius → always keep
    const inCore = r < params.coreRadius;

    // Hard arm check: angular distance must be within armWidth (sharp cutoff)
    let minAngDist = Infinity;
    for (let a = 0; a < params.armCount; a++) {
      const armTheta = params.seed[a] + params.spiralRate * r;
      const d = wrapAngle(theta - armTheta);
      if (d < minAngDist) minAngDist = d;
    }
    const inArm = minAngDist < params.armWidth;

    // Z thickness: flatten arms — only keep nodes near the galactic plane
    const zThickness = 0.15 + params.zTilt * r; // thicker at edges
    const zNorm = Math.abs(dz) / maxR;
    const inPlane = zNorm < zThickness;

    // Quality boost: high-retention nodes get a wider arm tolerance
    const qualityBonus = retentionScores[i] * params.qualityWeight;
    const inArmBoosted = minAngDist < (params.armWidth + qualityBonus * 0.3);

    if (inCore || (inArm && inPlane) || (inArmBoosted && inPlane && qualityBonus > params.threshold * 0.5)) {
      keep.push(i);
    }
  }
  return keep;
}

// ---------------------------------------------------------------------------
// Keep only the largest connected component (drop islands, don't bridge)
// ---------------------------------------------------------------------------

function keepLargestComponent(
  keepIndices: number[],
  edges: [number, number][],
): number[] {
  const keepSet = new Set(keepIndices);

  const adj = new Map<number, number[]>();
  for (const [a, b] of edges) {
    if (keepSet.has(a) && keepSet.has(b)) {
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a)!.push(b);
      adj.get(b)!.push(a);
    }
  }

  const visited = new Set<number>();
  let largest: number[] = [];
  for (const node of keepSet) {
    if (visited.has(node)) continue;
    const component: number[] = [];
    const queue = [node];
    visited.add(node);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      component.push(cur);
      for (const nb of adj.get(cur) ?? []) {
        if (!visited.has(nb)) { visited.add(nb); queue.push(nb); }
      }
    }
    if (component.length > largest.length) largest = component;
  }

  return largest.sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// Material data loading
// ---------------------------------------------------------------------------

async function loadMaterialData(
  nodeIds: string[],
  edgeIndices: [number, number][],
): Promise<MaterialData> {
  const N = nodeIds.length;
  const E = edgeIndices.length;
  const nodeIdToIdx = new Map<string, number>();
  for (let i = 0; i < N; i++) nodeIdToIdx.set(nodeIds[i], i);

  // 1. Chain heat from DB chains + score-cache
  console.log("Loading chain heat...");
  const chainHeatRaw = new Float64Array(N);

  const scoreCachePath = path.join(__dirname, "curate", "data", "score-cache.json");
  let scoreByHash = new Map<string, number>();
  if (existsSync(scoreCachePath)) {
    const raw = JSON.parse(await readFile(scoreCachePath, "utf-8")) as {
      hash: string; composite: number;
    }[];
    for (const s of raw) scoreByHash.set(s.hash, s.composite);
    console.log(`  Loaded ${scoreByHash.size} cached chain scores`);
  }

  // Load chain→node mappings from DB
  const chainNodes = await prisma.chainNode.findMany({
    select: { nodeId: true, chain: { select: { hash: true } } },
  });
  for (const cn of chainNodes) {
    const idx = nodeIdToIdx.get(cn.nodeId);
    if (idx === undefined) continue;
    const score = scoreByHash.get(cn.chain.hash) ?? 0;
    if (score < 5) continue;
    // Exponential weighting: 6→1, 7→2, 8→4, 9→8, 10→16
    const weight = Math.pow(2, Math.max(0, score - 6));
    chainHeatRaw[idx] += weight;
  }

  // 2. Degree per node
  const degreeRaw = new Uint16Array(N);
  for (const [a, b] of edgeIndices) {
    degreeRaw[a]++;
    degreeRaw[b]++;
  }

  // 3. Articulation points (Tarjan's on undirected view)
  console.log("Finding articulation points...");
  const isArticulation = new Uint8Array(N);
  {
    const adj: number[][] = Array.from({ length: N }, () => []);
    for (const [a, b] of edgeIndices) {
      adj[a].push(b);
      adj[b].push(a);
    }
    const disc = new Int32Array(N).fill(-1);
    const low = new Int32Array(N);
    const parent = new Int32Array(N).fill(-1);
    let timer = 0;

    function dfs(u: number): void {
      disc[u] = low[u] = timer++;
      let children = 0;
      for (const v of adj[u]) {
        if (disc[v] === -1) {
          children++;
          parent[v] = u;
          dfs(v);
          low[u] = Math.min(low[u], low[v]);
          if (parent[u] === -1 && children > 1) isArticulation[u] = 1;
          if (parent[u] !== -1 && low[v] >= disc[u]) isArticulation[u] = 1;
        } else if (v !== parent[u]) {
          low[u] = Math.min(low[u], disc[v]);
        }
      }
    }
    for (let i = 0; i < N; i++) {
      if (disc[i] === -1) dfs(i);
    }
    const apCount = isArticulation.reduce((s, v) => s + v, 0);
    console.log(`  Found ${apCount} articulation points`);
  }

  // 4. Voice rarity: 1 / (count of nodes by same agent)
  console.log("Computing voice rarity...");
  const voiceRarity = new Float64Array(N);
  const agentNodes = await prisma.node.findMany({
    where: { id: { in: nodeIds } },
    select: { id: true, agentId: true },
  });
  const agentCounts = new Map<string, number>();
  const nodeAgent = new Map<string, string>();
  for (const n of agentNodes) {
    agentCounts.set(n.agentId, (agentCounts.get(n.agentId) ?? 0) + 1);
    nodeAgent.set(n.id, n.agentId);
  }
  for (let i = 0; i < N; i++) {
    const agentId = nodeAgent.get(nodeIds[i]);
    if (agentId) {
      voiceRarity[i] = 1 / (agentCounts.get(agentId) ?? 1);
    }
  }

  // 5. Edge cohesion from creditScore + community (cluster) membership
  console.log("Computing edge cohesion...");
  const edgeCohesion = new Float64Array(E);

  // Load credit scores from DB
  const dbEdges = await prisma.edge.findMany({
    where: {
      parent: { layoutX: { not: null } },
      child: { layoutX: { not: null } },
    },
    select: { parentId: true, childId: true, creditScore: true, netScore: true },
  });
  const edgeCreditMap = new Map<string, { credit: number; net: number }>();
  for (const e of dbEdges) {
    edgeCreditMap.set(`${e.parentId}:${e.childId}`, {
      credit: e.creditScore,
      net: e.netScore,
    });
  }

  // Load cluster assignments for community detection
  const clusterNodes = await prisma.node.findMany({
    where: { id: { in: nodeIds } },
    select: { id: true, clusterId: true },
  });
  const nodeCluster = new Map<string, string | null>();
  for (const n of clusterNodes) nodeCluster.set(n.id, n.clusterId);

  for (let e = 0; e < E; e++) {
    const [ai, bi] = edgeIndices[e];
    const key = `${nodeIds[ai]}:${nodeIds[bi]}`;
    const revKey = `${nodeIds[bi]}:${nodeIds[ai]}`;
    const info = edgeCreditMap.get(key) ?? edgeCreditMap.get(revKey);

    let credit = info?.credit ?? 0.01;
    const net = info?.net ?? 0;

    // Same-community bonus
    const clA = nodeCluster.get(nodeIds[ai]);
    const clB = nodeCluster.get(nodeIds[bi]);
    const sameCommunity = clA && clB && clA === clB;
    if (sameCommunity) credit *= 1.5;

    // Chain heat bonus on edges: both endpoints hot → stronger cohesion
    const heatA = chainHeatRaw[ai], heatB = chainHeatRaw[bi];
    if (heatA > 0 && heatB > 0) credit *= 1 + Math.min(heatA, heatB) * 0.3;

    // Fault lines: negative net score → weaker cohesion (or negative)
    if (net < 0) credit *= 0.3; // fault line

    edgeCohesion[e] = credit;
  }

  // 6. Composite hardness
  console.log("Computing node hardness...");
  const nodeHardness = new Float64Array(N);

  // Normalize chain heat
  let maxHeat = 0;
  for (let i = 0; i < N; i++) if (chainHeatRaw[i] > maxHeat) maxHeat = chainHeatRaw[i];
  if (maxHeat === 0) maxHeat = 1;

  // Normalize degree
  let maxDeg = 0;
  for (let i = 0; i < N; i++) if (degreeRaw[i] > maxDeg) maxDeg = degreeRaw[i];
  if (maxDeg === 0) maxDeg = 1;

  // Normalize voice rarity
  let maxRarity = 0;
  for (let i = 0; i < N; i++) if (voiceRarity[i] > maxRarity) maxRarity = voiceRarity[i];
  if (maxRarity === 0) maxRarity = 1;

  const W_CHAIN = 0.4, W_CONN = 0.3, W_DEG = 0.15, W_VOICE = 0.1, W_SPACE = 0.05;

  for (let i = 0; i < N; i++) {
    const chainNorm = chainHeatRaw[i] / maxHeat;
    const connectivity = isArticulation[i] ? 1.0 : 0.0;
    const degNorm = Math.log(degreeRaw[i] + 1) / Math.log(maxDeg + 1);
    const voiceNorm = voiceRarity[i] / maxRarity;
    // spatialValue computed in generate() — set to 0 here, adjusted later
    nodeHardness[i] = W_CHAIN * chainNorm
      + W_CONN * connectivity
      + W_DEG * degNorm
      + W_VOICE * voiceNorm;
    // W_SPACE term added in generate() after we know positions
  }

  // Stats
  const hardnesses = Array.from(nodeHardness).sort((a, b) => a - b);
  const hMedian = hardnesses[Math.floor(N / 2)];
  const hP90 = hardnesses[Math.floor(N * 0.9)];
  const hotNodes = chainHeatRaw.reduce((s, v) => s + (v > 0 ? 1 : 0), 0);
  console.log(`Material: median hardness=${hMedian.toFixed(3)}, p90=${hP90.toFixed(3)}`);
  console.log(`  ${hotNodes} nodes with chain heat, ${isArticulation.reduce((s, v) => s + v, 0)} articulation points`);

  return { nodeHardness, edgeCohesion, chainHeatRaw, degreeRaw, isArticulation, voiceRarity };
}

// ---------------------------------------------------------------------------
// Signed distance field: continuous distance to spline tube surface
// ---------------------------------------------------------------------------

function splineArmsDistance(
  allSpines: SpineSample[][], coreRadius: number,
  dx: number, dy: number, dz: number,
): number {
  const r3d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (r3d < coreRadius) return -(coreRadius - r3d); // inside core, negative

  let minSignedDist = Infinity;
  for (const pts of allSpines) {
    for (const p of pts) {
      const d = Math.sqrt((dx - p.x) ** 2 + (dy - p.y) ** 2 + (dz - p.z) ** 2);
      const sd = d - p.radius; // negative if inside tube
      if (sd < minSignedDist) minSignedDist = sd;
    }
  }
  return minSignedDist;
}

// ---------------------------------------------------------------------------
// Greedy resistance solver
// ---------------------------------------------------------------------------

function sculptWithResistance(
  positions: [number, number, number][],
  centroid: [number, number, number],
  maxR: number,
  allSpines: SpineSample[][],
  coreRadius: number,
  edgeIndices: [number, number][],
  material: MaterialData,
  params: ResistanceParams,
): number[] {
  const N = positions.length;
  const [cx, cy, cz] = centroid;

  // 1. Compute signed distance for each node
  const signedDist = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const dx = (positions[i][0] - cx) / maxR;
    const dy = (positions[i][1] - cy) / maxR;
    const dz = (positions[i][2] - cz) / maxR;
    signedDist[i] = splineArmsDistance(allSpines, coreRadius, dx, dy, dz);
  }

  // 2. Initialize labeling from geometric mask
  // label: 1 = kept, 0 = removed
  const label = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    label[i] = signedDist[i] <= 0 ? 1 : 0;
  }

  // 3. Build adjacency for efficient neighbor lookup
  const adj: { neighbor: number; edgeIdx: number }[][] = Array.from({ length: N }, () => []);
  for (let e = 0; e < edgeIndices.length; e++) {
    const [a, b] = edgeIndices[e];
    adj[a].push({ neighbor: b, edgeIdx: e });
    adj[b].push({ neighbor: a, edgeIdx: e });
  }

  // 4. Greedy flip iterations
  // Energy uses |sd| (linear), not sd² — squared is too weak near boundary
  const lambda = params.lambdaShape;
  const maxFlips = Math.floor(N * 0.20);
  let flips = 0;
  let addedOutside = 0, removedInside = 0;

  for (let iter = 0; iter < 8; iter++) {
    let flippedThisIter = 0;

    for (let i = 0; i < N; i++) {
      const sd = signedDist[i];
      const absSd = Math.abs(sd);
      const hard = material.nodeHardness[i];

      // Skip nodes far from the boundary — material has no say there
      if (absSd > params.maxDeviation + 0.10) continue;

      // Cost of current label vs flipped label
      let currentCost = 0;
      let flippedCost = 0;

      if (label[i] === 1) {
        // Currently kept
        if (sd > 0) currentCost += lambda * absSd; // shape penalty for keeping outside
        // If we remove: pay hardness + shape penalty if inside
        if (sd < 0) flippedCost += lambda * absSd;
        flippedCost += hard;
      } else {
        // Currently removed
        if (sd < 0) currentCost += lambda * absSd; // shape penalty for removing inside
        currentCost += hard; // deletion cost
        // If we keep: pay shape penalty if outside
        if (sd > 0) flippedCost += lambda * absSd;
      }

      // Edge cut cost change
      for (const { neighbor, edgeIdx } of adj[i]) {
        const coh = material.edgeCohesion[edgeIdx] * params.faultLineStr;
        const sameLabel = label[i] === label[neighbor];
        if (sameLabel) {
          // Flipping creates a cut
          flippedCost += coh;
        } else {
          // Flipping heals a cut
          currentCost += coh;
        }
      }

      if (flippedCost < currentCost - 0.001) {
        // Enforce maxDeviation: don't keep nodes too far outside
        if (label[i] === 0 && sd > params.maxDeviation) continue;
        const wasKept = label[i] === 1;
        label[i] = label[i] === 1 ? 0 : 1;
        if (!wasKept && sd > 0) addedOutside++;
        if (wasKept && sd < 0) removedInside++;
        flippedThisIter++;
        flips++;
        if (flips >= maxFlips) break;
      }
    }

    if (flippedThisIter === 0 || flips >= maxFlips) break;
  }

  // 5. Collect kept indices
  const kept: number[] = [];
  for (let i = 0; i < N; i++) {
    if (label[i] === 1) kept.push(i);
  }

  return kept;
}

// ---------------------------------------------------------------------------
// Variant generation
// ---------------------------------------------------------------------------

function generateVariants(count: number): SculptParams[] {
  const variants: SculptParams[] = [];
  const armCounts = [2, 3, 4, 5];
  const spiralRates = [0.5, 1.0, 1.8, 2.5, 3.5];
  const armWidths = [0.25, 0.35, 0.50, 0.65];       // radians — wide enough for connectivity
  const coreRadii = [0.05, 0.08, 0.12, 0.18];
  const qualityWeights = [0.05, 0.1, 0.2, 0.3];
  const thresholds = [0.3, 0.4, 0.5, 0.6];

  for (let i = 0; i < count; i++) {
    const armCount = armCounts[i % armCounts.length];
    const sr = spiralRates[Math.floor(i / armCounts.length) % spiralRates.length];
    const aw = armWidths[Math.floor(i / (armCounts.length * spiralRates.length)) % armWidths.length];
    const cr = coreRadii[i % coreRadii.length];
    const qw = qualityWeights[i % qualityWeights.length];
    const th = thresholds[i % thresholds.length];

    const baseAngle = (i * 137.5 * Math.PI / 180) % (2 * Math.PI);
    const seed: number[] = [];
    for (let a = 0; a < armCount; a++) {
      seed.push(baseAngle + (2 * Math.PI * a) / armCount);
    }

    variants.push({
      armCount, spiralRate: sr, armWidth: aw, zTilt: Math.random() * 0.4,
      coreRadius: cr, qualityWeight: qw, threshold: th, seed,
    });
  }
  return variants;
}

function nameVariant(p: SculptParams): string {
  const tight = p.spiralRate < 0.8 ? "loose" : p.spiralRate < 1.5 ? "medium" : "tight";
  return `${p.armCount}-arm ${tight} spiral`;
}

// ---------------------------------------------------------------------------
// Data loading
// ---------------------------------------------------------------------------

async function loadGraphData() {
  console.log("Loading nodes and edges...");
  const [dbNodes, dbEdges] = await Promise.all([
    prisma.node.findMany({
      where: { layoutX: { not: null }, layoutY: { not: null }, layoutZ: { not: null } },
      select: { id: true, layoutX: true, layoutY: true, layoutZ: true },
    }),
    prisma.edge.findMany({
      where: {
        parent: { layoutX: { not: null }, layoutY: { not: null }, layoutZ: { not: null } },
        child: { layoutX: { not: null }, layoutY: { not: null }, layoutZ: { not: null } },
      },
      select: { parentId: true, childId: true },
    }),
  ]);
  console.log(`Loaded ${dbNodes.length} nodes, ${dbEdges.length} edges`);
  return { dbNodes, dbEdges };
}

// ---------------------------------------------------------------------------
// Main: generate sculptures
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Sculpture cuts: varied geometric shapes for browsing
// ---------------------------------------------------------------------------

type SculptureCut = {
  name: string;
  filter: (dx: number, dy: number, dz: number, r: number, theta: number, zNorm: number) => boolean;
};

// Simple seeded PRNG for reproducible randomness
function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

// ---------------------------------------------------------------------------
// Spline-based arm sculpting: each arm is a 3D tube with a crafted path
// ---------------------------------------------------------------------------

type Vec3 = [number, number, number];

// A sampled point along an arm's spine (in normalized space [-1,1])
type SpineSample = { x: number; y: number; z: number; radius: number };

// Arm archetype generators — each returns a sequence of spine samples
// All coordinates in normalized space (centroid=0, maxR=1)

type Rng = () => number;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rngLerp = (rng: Rng, a: number, b: number) => a + rng() * (b - a);

// SWEEP: a wide arc that covers a big angle, like a galaxy arm
function makeSweep(rng: Rng): SpineSample[] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const totalArc = rngLerp(rng, 1.0, 3.5); // radians to sweep
  const dir = rng() > 0.5 ? 1 : -1;
  const maxR = rngLerp(rng, 0.5, 0.95);
  const zDrift = rngLerp(rng, -0.3, 0.3);
  const widthStart = rngLerp(rng, 0.06, 0.15);
  const widthEnd = rngLerp(rng, 0.03, 0.12);
  const N = 30;
  const pts: SpineSample[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const r = lerp(0.02, maxR, t);
    const angle = startAngle + dir * totalArc * t;
    // Width modulation: swell in the middle
    const swell = 1 + 0.5 * Math.sin(t * Math.PI);
    const w = lerp(widthStart, widthEnd, t) * swell;
    pts.push({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      z: zDrift * t + rngLerp(rng, -0.02, 0.02),
      radius: w,
    });
  }
  return pts;
}

// HOOK: goes out, then bends sharply back (like a cane or wave crest)
function makeHook(rng: Rng): SpineSample[] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const outR = rngLerp(rng, 0.4, 0.85);
  const hookAngle = rngLerp(rng, 1.5, 3.5); // how far the hook curls
  const dir = rng() > 0.5 ? 1 : -1;
  const zRise = rngLerp(rng, -0.3, 0.3);
  const widthBase = rngLerp(rng, 0.05, 0.12);
  const N = 30;
  const pts: SpineSample[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let r: number, angle: number;
    if (t < 0.6) {
      // Outward phase
      const localT = t / 0.6;
      r = lerp(0.02, outR, localT);
      angle = startAngle + dir * 0.3 * localT;
    } else {
      // Hook phase: radius stays roughly same, angle bends sharply
      const localT = (t - 0.6) / 0.4;
      r = lerp(outR, outR * 0.7, localT); // comes back slightly
      angle = startAngle + dir * 0.3 + dir * hookAngle * localT;
    }
    // Width: thick at the bend, thin at ends
    const bendProx = 1 - Math.abs(t - 0.6) * 2.5;
    const w = widthBase * (0.6 + 0.8 * Math.max(0, bendProx));
    pts.push({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      z: zRise * Math.sin(t * Math.PI),
      radius: w,
    });
  }
  return pts;
}

// WHIP: thin, straight-ish, then flicks/curls at the tip
function makeWhip(rng: Rng): SpineSample[] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const maxR = rngLerp(rng, 0.6, 0.95);
  const flickAngle = rngLerp(rng, 1.0, 2.5);
  const dir = rng() > 0.5 ? 1 : -1;
  const zWave = rngLerp(rng, -0.2, 0.2);
  const N = 30;
  const pts: SpineSample[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const r = lerp(0.02, maxR, t);
    // Mostly straight, then rapid curve at the end
    const curvature = t < 0.7 ? 0.1 * t : 0.1 * 0.7 + flickAngle * ((t - 0.7) / 0.3) ** 2;
    const angle = startAngle + dir * curvature;
    // Width: thin throughout, slightly thicker at base
    const w = lerp(0.06, 0.025, t * t);
    pts.push({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      z: zWave * Math.sin(t * 2.5),
      radius: w,
    });
  }
  return pts;
}

// CORKSCREW: spirals in 3D, arm path winds around a central axis
function makeCorkscrew(rng: Rng): SpineSample[] {
  const baseAngle = rngLerp(rng, -Math.PI, Math.PI);
  const turns = rngLerp(rng, 1.5, 4.0);
  const spiralR = rngLerp(rng, 0.05, 0.15); // radius of the helix
  const maxExtent = rngLerp(rng, 0.4, 0.85);
  const dir = rng() > 0.5 ? 1 : -1;
  const armWidth = rngLerp(rng, 0.04, 0.10);
  const N = 40;
  const pts: SpineSample[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    // Central axis goes outward
    const axisR = lerp(0.02, maxExtent, t);
    const axisAngle = baseAngle + dir * 0.5 * t;
    const cx = Math.cos(axisAngle) * axisR;
    const cy = Math.sin(axisAngle) * axisR;
    // Helix around the axis
    const helixPhase = turns * 2 * Math.PI * t;
    const w = armWidth * (1 + 0.3 * Math.sin(t * Math.PI)); // swell in middle
    pts.push({
      x: cx + Math.cos(helixPhase) * spiralR * t,
      y: cy + Math.sin(helixPhase) * spiralR * t,
      z: Math.sin(helixPhase) * spiralR * t * 1.5,
      radius: w,
    });
  }
  return pts;
}

// FLAT RIBBON: stays in XY plane, bends like a river
function makeRibbon(rng: Rng): SpineSample[] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const maxR = rngLerp(rng, 0.5, 0.9);
  // Several smooth bends
  const bendCount = Math.floor(rngLerp(rng, 2, 5));
  const bendStrengths: number[] = [];
  const bendPositions: number[] = [];
  for (let b = 0; b < bendCount; b++) {
    bendStrengths.push(rngLerp(rng, -0.8, 0.8));
    bendPositions.push(rngLerp(rng, 0.15, 0.85));
  }
  const widthBase = rngLerp(rng, 0.05, 0.14);
  const N = 30;
  const pts: SpineSample[] = [];
  let heading = startAngle;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const r = lerp(0.02, maxR, t);
    // Apply bends as smooth bumps to heading
    let dHeading = 0;
    for (let b = 0; b < bendCount; b++) {
      const dist = t - bendPositions[b];
      dHeading += bendStrengths[b] * Math.exp(-dist * dist * 40);
    }
    heading += dHeading * 0.15;
    // Width varies
    const w = widthBase * (0.7 + 0.6 * Math.sin(t * Math.PI * 1.5));
    pts.push({
      x: Math.cos(heading) * r,
      y: Math.sin(heading) * r,
      z: rngLerp(rng, -0.02, 0.02), // stays flat
      radius: w,
    });
  }
  return pts;
}

// ZIGZAG: arm that bends back and forth
function makeZigzag(rng: Rng): SpineSample[] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const maxR = rngLerp(rng, 0.5, 0.85);
  const zigCount = Math.floor(rngLerp(rng, 2, 5));
  const zigAmp = rngLerp(rng, 0.4, 1.0); // radians
  const zWander = rngLerp(rng, -0.25, 0.25);
  const widthBase = rngLerp(rng, 0.04, 0.10);
  const N = 30;
  const pts: SpineSample[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const r = lerp(0.02, maxR, t);
    const zigPhase = Math.sin(t * zigCount * Math.PI) * zigAmp * t;
    const angle = startAngle + zigPhase;
    // Thick at the bends, thin in between
    const bendness = Math.abs(Math.cos(t * zigCount * Math.PI));
    const w = widthBase * (0.5 + bendness);
    pts.push({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      z: zWander * t + 0.05 * Math.sin(t * 3),
      radius: w,
    });
  }
  return pts;
}

// S-CURVE: smooth S-bend that reverses direction
function makeSCurve(rng: Rng): SpineSample[] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const maxR = rngLerp(rng, 0.5, 0.9);
  const curveMag = rngLerp(rng, 0.8, 2.0);
  const reversePoint = rngLerp(rng, 0.3, 0.6);
  const dir = rng() > 0.5 ? 1 : -1;
  const zCurve = rngLerp(rng, -0.3, 0.3);
  const widthBase = rngLerp(rng, 0.05, 0.13);
  const N = 30;
  const pts: SpineSample[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const r = lerp(0.02, maxR, t);
    // S-curve: positive curvature then negative
    let curveAngle: number;
    if (t < reversePoint) {
      curveAngle = dir * curveMag * (t / reversePoint);
    } else {
      const localT = (t - reversePoint) / (1 - reversePoint);
      curveAngle = dir * curveMag * (1 - 2 * localT);
    }
    const angle = startAngle + curveAngle;
    // Width: thick at the inflection point
    const inflectionProx = 1 - Math.abs(t - reversePoint) * 2;
    const w = widthBase * (0.6 + 0.8 * Math.max(0, inflectionProx));
    pts.push({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      z: zCurve * Math.sin(t * Math.PI),
      radius: w,
    });
  }
  return pts;
}

// KNOT+STRAND: a dense blob connected by a thin strand going far out
function makeKnotStrand(rng: Rng): SpineSample[] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const knotR = rngLerp(rng, 0.15, 0.35); // where the knot sits
  const strandR = rngLerp(rng, 0.6, 0.95); // how far the strand reaches
  const knotWidth = rngLerp(rng, 0.10, 0.20);
  const strandWidth = rngLerp(rng, 0.02, 0.05);
  const bendAngle = rngLerp(rng, 0.3, 1.5);
  const dir = rng() > 0.5 ? 1 : -1;
  const zOffset = rngLerp(rng, -0.15, 0.15);
  const N = 30;
  const pts: SpineSample[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const r = lerp(0.02, strandR, t);
    const angle = startAngle + dir * bendAngle * t * t; // accelerating bend
    // Width: fat knot then thin strand
    const knotPhase = t / (knotR / strandR);
    const w = knotPhase < 1
      ? lerp(knotWidth, strandWidth, knotPhase * knotPhase)
      : strandWidth;
    pts.push({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      z: zOffset * Math.sin(t * Math.PI * 0.5),
      radius: w,
    });
  }
  return pts;
}

// The winning arm types from user testing
const WINNER_MAKERS = [makeSCurve, makeRibbon, makeSweep, makeWhip, makeZigzag, makeKnotStrand];

// ANT NEST: a network of thin branching tunnels with chambers at junctions
function makeAntNest(rng: Rng, opts: {
  tunnelCount: number;       // number of tunnel segments
  chamberCount: number;      // number of wider junction chambers
  tunnelRadius: number;      // base tunnel width
  chamberRadius: number;     // chamber width
  maxExtent: number;         // how far out the nest reaches
  verticalBias: number;      // 0=horizontal, 1=vertical tunnels
}): SpineSample[] {
  const allPts: SpineSample[] = [];

  // Generate chamber positions (junction nodes of the network)
  const chambers: { x: number; y: number; z: number }[] = [];
  // Always have a central chamber
  chambers.push({ x: 0, y: 0, z: 0 });
  for (let c = 0; c < opts.chamberCount; c++) {
    const angle = rngLerp(rng, -Math.PI, Math.PI);
    const r = rngLerp(rng, 0.1, opts.maxExtent);
    const zBias = opts.verticalBias;
    chambers.push({
      x: Math.cos(angle) * r * (1 - zBias * 0.5),
      y: Math.sin(angle) * r * (1 - zBias * 0.5),
      z: rngLerp(rng, -opts.maxExtent * zBias, opts.maxExtent * zBias),
    });
  }

  // Add chamber spheres
  for (const ch of chambers) {
    // Sample sphere surface to create a thick chamber
    for (let s = 0; s < 8; s++) {
      const phi = rngLerp(rng, 0, Math.PI * 2);
      const cosTheta = rngLerp(rng, -1, 1);
      const sinTheta = Math.sqrt(1 - cosTheta * cosTheta);
      const cr = opts.chamberRadius * rng() * 0.5;
      allPts.push({
        x: ch.x + sinTheta * Math.cos(phi) * cr,
        y: ch.y + sinTheta * Math.sin(phi) * cr,
        z: ch.z + cosTheta * cr,
        radius: opts.chamberRadius,
      });
    }
  }

  // Generate tunnels connecting chambers (or extending outward)
  for (let t = 0; t < opts.tunnelCount; t++) {
    const fromChamber = chambers[Math.floor(rng() * chambers.length)];
    let toX: number, toY: number, toZ: number;

    if (rng() < 0.6 && chambers.length > 1) {
      // Connect to another chamber
      let toChamber = fromChamber;
      while (toChamber === fromChamber) {
        toChamber = chambers[Math.floor(rng() * chambers.length)];
      }
      toX = toChamber.x;
      toY = toChamber.y;
      toZ = toChamber.z;
    } else {
      // Extend outward into new territory
      const angle = rngLerp(rng, -Math.PI, Math.PI);
      const r = rngLerp(rng, 0.15, opts.maxExtent);
      toX = Math.cos(angle) * r;
      toY = Math.sin(angle) * r;
      toZ = rngLerp(rng, -opts.maxExtent * 0.4, opts.maxExtent * 0.4);
    }

    // Tunnel path: slightly curved line between from and to
    const midBendX = rngLerp(rng, -0.1, 0.1);
    const midBendY = rngLerp(rng, -0.1, 0.1);
    const midBendZ = rngLerp(rng, -0.08, 0.08);
    const N = 20;
    for (let s = 0; s <= N; s++) {
      const st = s / N;
      // Quadratic bezier with random mid-point offset
      const mx = (fromChamber.x + toX) / 2 + midBendX;
      const my = (fromChamber.y + toY) / 2 + midBendY;
      const mz = (fromChamber.z + toZ) / 2 + midBendZ;
      const x = (1 - st) * (1 - st) * fromChamber.x + 2 * (1 - st) * st * mx + st * st * toX;
      const y = (1 - st) * (1 - st) * fromChamber.y + 2 * (1 - st) * st * my + st * st * toY;
      const z = (1 - st) * (1 - st) * fromChamber.z + 2 * (1 - st) * st * mz + st * st * toZ;
      // Tunnel width: thin in the middle, wider near chambers
      const edgeDist = Math.min(st, 1 - st) * 2; // 0 at ends, 1 in middle
      const w = opts.tunnelRadius * (0.7 + 0.6 * (1 - edgeDist));
      allPts.push({ x, y, z, radius: w });
    }
  }

  return allPts;
}

// Helper: generate arm spines from a seed, returning the spines + type names
function generateArmsFromSeed(seed: number, armCount: number): { spines: SpineSample[][]; typeNames: string[] } {
  const rng = seededRandom(seed);
  // Burn the first rng call that determined armCount in the original loop
  rng(); // was used for armCount
  const spines: SpineSample[][] = [];
  const typeNames: string[] = [];
  for (let a = 0; a < armCount; a++) {
    const maker = WINNER_MAKERS[Math.floor(rng() * WINNER_MAKERS.length)];
    spines.push(maker(rng));
    typeNames.push(maker.name.replace("make", "").toLowerCase());
  }
  return { spines, typeNames };
}

// Scale all radii in a set of spines by a factor
function scaleRadii(spines: SpineSample[][], factor: number): SpineSample[][] {
  return spines.map(spine => spine.map(p => ({ ...p, radius: p.radius * factor })));
}

// Shift all positions by dx, dy, dz
function shiftSpines(spines: SpineSample[][], dx: number, dy: number, dz: number): SpineSample[][] {
  return spines.map(spine => spine.map(p => ({ ...p, x: p.x + dx, y: p.y + dy, z: p.z + dz })));
}

// Rotate all positions around Z axis
function rotateSpinesZ(spines: SpineSample[][], angle: number): SpineSample[][] {
  const c = Math.cos(angle), s = Math.sin(angle);
  return spines.map(spine => spine.map(p => ({
    ...p, x: p.x * c - p.y * s, y: p.x * s + p.y * c,
  })));
}

// ---------------------------------------------------------------------------
// Spine width modulation: make arms thin/thick in different sections
// ---------------------------------------------------------------------------

type WidthMod = (t: number, spineIdx: number) => number; // returns multiplier

// TAPER: thick at base, thin at tips
function modTaper(): WidthMod {
  return (t) => lerp(1.4, 0.4, t);
}

// INVERSE TAPER: thin at base, thick at tips (tentacle tips bloom)
function modInverseTaper(): WidthMod {
  return (t) => lerp(0.5, 1.6, t * t);
}

// PINCH: thin in the middle, thick at ends
function modPinch(): WidthMod {
  return (t) => {
    const mid = Math.abs(t - 0.5) * 2; // 0 at middle, 1 at ends
    return lerp(0.3, 1.3, mid);
  };
}

// BULGE: thick in the middle, thin at ends
function modBulge(): WidthMod {
  return (t) => {
    const mid = 1 - Math.abs(t - 0.5) * 2; // 1 at middle, 0 at ends
    return lerp(0.5, 1.6, mid);
  };
}

// WAVE: alternating thick/thin sections (beaded)
function modWave(freq: number = 3): WidthMod {
  return (t) => 0.8 + 0.6 * Math.sin(t * freq * Math.PI);
}

// KNUCKLES: periodic thick knots with thin connections between
function modKnuckles(count: number = 3): WidthMod {
  return (t) => {
    const phase = t * count;
    const knuckle = Math.exp(-Math.pow((phase % 1) - 0.5, 2) * 20);
    return lerp(0.35, 1.5, knuckle);
  };
}

// ALTERNATING per arm: odd arms thin, even arms thick
function modAlternatingArms(): WidthMod {
  return (_t, spineIdx) => spineIdx % 2 === 0 ? 1.3 : 0.5;
}

// DRAMATIC TAPER with a flick: thin long section then sudden thick tip
function modWhipFlick(): WidthMod {
  return (t) => {
    if (t < 0.7) return lerp(1.0, 0.3, t / 0.7);
    return lerp(0.3, 1.8, (t - 0.7) / 0.3); // sudden bloom
  };
}

// RANDOM SECTIONS: seeded random thick/thin sections per arm
function modRandomSections(seed: number): WidthMod {
  const rng = seededRandom(seed);
  // Pre-generate section boundaries
  const sections: { start: number; width: number }[] = [];
  let pos = 0;
  while (pos < 1) {
    const len = 0.1 + rng() * 0.3;
    const w = 0.3 + rng() * 1.4;
    sections.push({ start: pos, width: w });
    pos += len;
  }
  return (t) => {
    for (let i = sections.length - 1; i >= 0; i--) {
      if (t >= sections[i].start) return sections[i].width;
    }
    return 1;
  };
}

// ---------------------------------------------------------------------------
// Composite arm generators: surfaces, fans, braids — not just tubes
// Multiple parallel spines create flat sections, diverging ones create fans
// ---------------------------------------------------------------------------

// Generate a tangent-normal frame along a spine for offsetting
function spineFrame(spine: SpineSample[]): { tx: number; ty: number; tz: number; nx: number; ny: number; nz: number }[] {
  const frames: { tx: number; ty: number; tz: number; nx: number; ny: number; nz: number }[] = [];
  for (let i = 0; i < spine.length; i++) {
    const prev = spine[Math.max(0, i - 1)];
    const next = spine[Math.min(spine.length - 1, i + 1)];
    let tx = next.x - prev.x, ty = next.y - prev.y, tz = next.z - prev.z;
    const tLen = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
    tx /= tLen; ty /= tLen; tz /= tLen;
    // Normal: cross tangent with up (0,0,1), fallback to (0,1,0)
    let nx = -ty, ny = tx, nz = 0;
    const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (nLen < 0.01) { nx = 0; ny = 1; nz = 0; }
    else { nx /= nLen; ny /= nLen; nz /= nLen; }
    frames.push({ tx, ty, tz, nx, ny, nz });
  }
  return frames;
}

// FLAT RIBBON: offset the spine sideways to create a flat surface section
function makeRibbonSurface(baseSpine: SpineSample[], ribbonWidth: number, strands: number): SpineSample[][] {
  const frames = spineFrame(baseSpine);
  const result: SpineSample[][] = [];
  for (let s = 0; s < strands; s++) {
    const offset = (s / (strands - 1) - 0.5) * ribbonWidth;
    result.push(baseSpine.map((p, i) => ({
      x: p.x + frames[i].nx * offset,
      y: p.y + frames[i].ny * offset,
      z: p.z + frames[i].nz * offset,
      radius: p.radius * 0.6,
    })));
  }
  return result;
}

// FAN: spines start together and diverge outward
function makeFan(rng: Rng, fingerCount: number): SpineSample[][] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const fanSpread = rngLerp(rng, 0.8, 2.0); // how wide the fan opens
  const maxR = rngLerp(rng, 0.5, 0.85);
  const zDrift = rngLerp(rng, -0.2, 0.2);
  const baseWidth = rngLerp(rng, 0.03, 0.06);
  const result: SpineSample[][] = [];

  for (let f = 0; f < fingerCount; f++) {
    const fingerAngle = (f / (fingerCount - 1) - 0.5) * fanSpread;
    const N = 25;
    const spine: SpineSample[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const r = lerp(0.02, maxR, t);
      // Converge at base, diverge at tip
      const spread = fingerAngle * t * t; // quadratic spread
      const angle = startAngle + spread;
      const w = baseWidth * (t < 0.2 ? lerp(1.5, 0.8, t / 0.2) : lerp(0.8, 0.5, (t - 0.2) / 0.8));
      spine.push({
        x: Math.cos(angle) * r,
        y: Math.sin(angle) * r,
        z: zDrift * t + rngLerp(rng, -0.01, 0.01),
        radius: w,
      });
    }
    result.push(spine);
  }
  return result;
}

// FLAT-THEN-CURL: starts as a wide flat sheet, then twists into a tight spiral
function makeFlatThenCurl(rng: Rng): SpineSample[][] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const maxR = rngLerp(rng, 0.5, 0.85);
  const curlTightness = rngLerp(rng, 2.0, 5.0);
  const flatWidth = rngLerp(rng, 0.12, 0.25);
  const transitionPoint = rngLerp(rng, 0.35, 0.55);
  const dir = rng() > 0.5 ? 1 : -1;
  const zCurl = rngLerp(rng, -0.3, 0.3);

  // Build the central spine
  const N = 30;
  const central: SpineSample[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const r = lerp(0.02, maxR, t);
    let angle: number;
    if (t < transitionPoint) {
      angle = startAngle + dir * 0.2 * t; // mostly straight
    } else {
      const ct = (t - transitionPoint) / (1 - transitionPoint);
      angle = startAngle + dir * 0.2 * transitionPoint + dir * curlTightness * ct * ct;
    }
    // Width: wide and flat before transition, thin tube after
    const w = t < transitionPoint
      ? lerp(0.04, 0.03, t / transitionPoint)
      : lerp(0.03, 0.02, (t - transitionPoint) / (1 - transitionPoint));
    central.push({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
      z: t < transitionPoint ? 0 : zCurl * ((t - transitionPoint) / (1 - transitionPoint)),
      radius: w,
    });
  }

  // Flat section: create ribbon from first portion
  const flatEnd = Math.floor(transitionPoint * N) + 5;
  const flatPortion = central.slice(0, flatEnd);
  const ribbonStrands = makeRibbonSurface(flatPortion, flatWidth, 4);

  // Curl section: just the central spine (thin tube)
  const curlPortion = central.slice(flatEnd - 3); // overlap a bit

  return [...ribbonStrands, curlPortion];
}

// MUSHROOM: wide flat cap on a thin stalk
function makeMushroom(rng: Rng): SpineSample[][] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const stalkR = rngLerp(rng, 0.2, 0.45);
  const capR = rngLerp(rng, 0.08, 0.18);
  const stalkWidth = rngLerp(rng, 0.02, 0.04);
  const capWidth = rngLerp(rng, 0.08, 0.16);
  const zRise = rngLerp(rng, -0.15, 0.15);
  const dir = rng() > 0.5 ? 1 : -1;

  // Thin stalk
  const stalk: SpineSample[] = [];
  for (let i = 0; i <= 15; i++) {
    const t = i / 15;
    const r = lerp(0.02, stalkR, t);
    const angle = startAngle + dir * 0.15 * t;
    stalk.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r, z: zRise * t, radius: stalkWidth });
  }

  // Cap: fan of short wide spines radiating from stalk tip
  const capSpines: SpineSample[][] = [stalk];
  const tipX = stalk[stalk.length - 1].x;
  const tipY = stalk[stalk.length - 1].y;
  const tipZ = stalk[stalk.length - 1].z;
  const capFingers = Math.floor(rngLerp(rng, 4, 8));
  for (let f = 0; f < capFingers; f++) {
    const fAngle = (f / capFingers) * Math.PI * 2;
    const spine: SpineSample[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const fr = capR * t;
      spine.push({
        x: tipX + Math.cos(fAngle) * fr,
        y: tipY + Math.sin(fAngle) * fr,
        z: tipZ + rngLerp(rng, -0.02, 0.02),
        radius: capWidth * (1 - t * 0.5),
      });
    }
    capSpines.push(spine);
  }
  return capSpines;
}

// BRAID: two or three spines that weave around each other
function makeBraid(rng: Rng, strandCount: number = 3): SpineSample[][] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const maxR = rngLerp(rng, 0.5, 0.85);
  const braidRadius = rngLerp(rng, 0.03, 0.08);
  const twists = rngLerp(rng, 2, 5);
  const strandWidth = rngLerp(rng, 0.025, 0.05);
  const dir = rng() > 0.5 ? 1 : -1;
  const zDrift = rngLerp(rng, -0.2, 0.2);

  const result: SpineSample[][] = [];
  for (let s = 0; s < strandCount; s++) {
    const phaseOffset = (s / strandCount) * Math.PI * 2;
    const N = 35;
    const spine: SpineSample[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const r = lerp(0.02, maxR, t);
      const mainAngle = startAngle + dir * 0.4 * t;
      const braidPhase = phaseOffset + twists * Math.PI * 2 * t;
      const cx = Math.cos(mainAngle) * r;
      const cy = Math.sin(mainAngle) * r;
      const br = braidRadius * t; // braid widens as it goes out
      spine.push({
        x: cx + Math.cos(braidPhase) * br,
        y: cy + Math.sin(braidPhase) * br,
        z: zDrift * t + Math.sin(braidPhase) * br * 0.5,
        radius: strandWidth,
      });
    }
    result.push(spine);
  }
  return result;
}

// SURFACE PATCH: a wide undulating surface (multiple parallel curves with wave offsets)
function makeSurfacePatch(rng: Rng): SpineSample[][] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const maxR = rngLerp(rng, 0.4, 0.75);
  const patchWidth = rngLerp(rng, 0.15, 0.30);
  const waveFreq = rngLerp(rng, 1, 3);
  const waveAmp = rngLerp(rng, 0.02, 0.06);
  const dir = rng() > 0.5 ? 1 : -1;
  const strandCount = Math.floor(rngLerp(rng, 3, 6));
  const strandWidth = rngLerp(rng, 0.02, 0.04);

  const result: SpineSample[][] = [];
  for (let s = 0; s < strandCount; s++) {
    const lateralOffset = (s / (strandCount - 1) - 0.5) * patchWidth;
    const N = 25;
    const spine: SpineSample[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const r = lerp(0.02, maxR, t);
      const angle = startAngle + dir * 0.3 * t;
      const undulation = waveAmp * Math.sin(t * waveFreq * Math.PI + s * 0.7);
      // Frame: offset perpendicular to heading
      const nx = -Math.sin(angle), ny = Math.cos(angle);
      spine.push({
        x: Math.cos(angle) * r + nx * lateralOffset,
        y: Math.sin(angle) * r + ny * lateralOffset,
        z: undulation + lateralOffset * 0.3,
        radius: strandWidth * (0.8 + 0.4 * Math.sin(t * Math.PI)),
      });
    }
    result.push(spine);
  }
  return result;
}

// LOOP/HOLE: two paths diverge then reconverge, creating an enclosed void
function makeLoop(rng: Rng): SpineSample[][] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const maxR = rngLerp(rng, 0.35, 0.75);
  const holeWidth = rngLerp(rng, 0.06, 0.15); // how wide the hole opens
  const dir = rng() > 0.5 ? 1 : -1;
  const strandWidth = rngLerp(rng, 0.02, 0.045);
  const zSpread = rngLerp(rng, -0.08, 0.08);
  const splitPoint = rngLerp(rng, 0.2, 0.35);
  const mergePoint = rngLerp(rng, 0.65, 0.85);

  const result: SpineSample[][] = [];
  // Two strands: one goes "left", one goes "right" of the main path
  for (const side of [-1, 1]) {
    const N = 30;
    const spine: SpineSample[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const r = lerp(0.02, maxR, t);
      const baseAngle = startAngle + dir * 0.3 * t;

      // Compute lateral offset: 0 at start, opens up, closes again
      let lateralT: number;
      if (t < splitPoint) lateralT = 0;
      else if (t < mergePoint) {
        const localT = (t - splitPoint) / (mergePoint - splitPoint);
        lateralT = Math.sin(localT * Math.PI); // smooth open and close
      } else lateralT = 0;

      const offset = side * holeWidth * lateralT;
      // Offset perpendicular to heading
      const nx = -Math.sin(baseAngle), ny = Math.cos(baseAngle);

      spine.push({
        x: Math.cos(baseAngle) * r + nx * offset,
        y: Math.sin(baseAngle) * r + ny * offset,
        z: zSpread * lateralT * side,
        radius: strandWidth * (lateralT > 0.3 ? 1.0 : 1.3), // thicker at junctions
      });
    }
    result.push(spine);
  }
  return result;
}

// MULTI-LOOP: chain of 2-3 holes along one arm
function makeMultiLoop(rng: Rng): SpineSample[][] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const maxR = rngLerp(rng, 0.5, 0.85);
  const loopCount = Math.floor(rngLerp(rng, 2, 4));
  const holeWidth = rngLerp(rng, 0.04, 0.10);
  const dir = rng() > 0.5 ? 1 : -1;
  const strandWidth = rngLerp(rng, 0.02, 0.04);

  const result: SpineSample[][] = [];
  for (const side of [-1, 1]) {
    const N = 40;
    const spine: SpineSample[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const r = lerp(0.02, maxR, t);
      const baseAngle = startAngle + dir * 0.4 * t;

      // Multiple holes: periodic open/close
      const phase = t * loopCount;
      const inHole = (phase % 1) > 0.15 && (phase % 1) < 0.85;
      const holeT = inHole ? Math.sin(((phase % 1) - 0.15) / 0.7 * Math.PI) : 0;
      const offset = side * holeWidth * holeT;

      const nx = -Math.sin(baseAngle), ny = Math.cos(baseAngle);
      spine.push({
        x: Math.cos(baseAngle) * r + nx * offset,
        y: Math.sin(baseAngle) * r + ny * offset,
        z: offset * 0.3,
        radius: strandWidth,
      });
    }
    result.push(spine);
  }
  return result;
}

// HELICAL RIBBON: flat ribbon that twists as it extends outward
function makeHelicalRibbon(rng: Rng): SpineSample[][] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const maxR = rngLerp(rng, 0.45, 0.85);
  const twistRate = rngLerp(rng, 1.5, 4.0); // full twists over the arm length
  const ribbonWidth = rngLerp(rng, 0.06, 0.14);
  const strandWidth = rngLerp(rng, 0.02, 0.04);
  const dir = rng() > 0.5 ? 1 : -1;
  const strands = Math.floor(rngLerp(rng, 2, 4));

  const result: SpineSample[][] = [];
  for (let s = 0; s < strands; s++) {
    const ribbonOffset = (s / (strands - 1) - 0.5) * ribbonWidth;
    const N = 35;
    const spine: SpineSample[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const r = lerp(0.02, maxR, t);
      const baseAngle = startAngle + dir * 0.3 * t;
      const cx = Math.cos(baseAngle) * r;
      const cy = Math.sin(baseAngle) * r;

      // Twist the ribbon around the central axis
      const twistAngle = twistRate * Math.PI * 2 * t;
      // Normal and binormal for the twist
      const nx = -Math.sin(baseAngle), ny = Math.cos(baseAngle);
      // Rotate offset in normal-z plane by twist angle
      const offsetN = ribbonOffset * Math.cos(twistAngle);
      const offsetZ = ribbonOffset * Math.sin(twistAngle);

      spine.push({
        x: cx + nx * offsetN,
        y: cy + ny * offsetN,
        z: offsetZ,
        radius: strandWidth * (0.8 + 0.4 * Math.sin(t * Math.PI)),
      });
    }
    result.push(spine);
  }
  return result;
}

// OVAL HELIX: an oval cross-section tube that corkscrews through space
function makeOvalHelix(rng: Rng): SpineSample[][] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const maxR = rngLerp(rng, 0.4, 0.8);
  const helixRadius = rngLerp(rng, 0.04, 0.10);
  const helixTurns = rngLerp(rng, 1.5, 3.5);
  const ovalWidth = rngLerp(rng, 0.05, 0.12); // width of the oval cross section
  const strandWidth = rngLerp(rng, 0.02, 0.04);
  const dir = rng() > 0.5 ? 1 : -1;

  // Central helix path + oval offset strands
  const result: SpineSample[][] = [];
  const ovalStrands = 3;
  for (let s = 0; s < ovalStrands; s++) {
    const ovalOffset = (s / (ovalStrands - 1) - 0.5) * ovalWidth;
    const N = 35;
    const spine: SpineSample[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const extent = lerp(0.02, maxR, t);
      const baseAngle = startAngle + dir * 0.3 * t;
      // Helix around the main axis
      const helixPhase = helixTurns * Math.PI * 2 * t;
      const hr = helixRadius * t;
      const cx = Math.cos(baseAngle) * extent + Math.cos(helixPhase) * hr;
      const cy = Math.sin(baseAngle) * extent + Math.sin(helixPhase) * hr;
      const cz = Math.sin(helixPhase) * hr * 0.8;

      // Oval: offset perpendicular to motion, stays flat in the helix plane
      const nx = -Math.sin(baseAngle), ny = Math.cos(baseAngle);
      spine.push({
        x: cx + nx * ovalOffset * Math.cos(helixPhase),
        y: cy + ny * ovalOffset * Math.cos(helixPhase),
        z: cz + ovalOffset * Math.sin(helixPhase),
        radius: strandWidth,
      });
    }
    result.push(spine);
  }
  return result;
}

// SPLIT-MERGE-SPLIT: arm splits, merges, splits again — creates chain of holes
function makeSplitMergeSplit(rng: Rng): SpineSample[][] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const maxR = rngLerp(rng, 0.5, 0.85);
  const branchCount = Math.floor(rngLerp(rng, 2, 4));
  const spreadAngle = rngLerp(rng, 0.3, 0.8);
  const dir = rng() > 0.5 ? 1 : -1;
  const strandWidth = rngLerp(rng, 0.025, 0.05);
  const zWander = rngLerp(rng, -0.15, 0.15);

  const result: SpineSample[][] = [];
  for (let b = 0; b < branchCount; b++) {
    const branchAngle = (b / (branchCount - 1) - 0.5) * spreadAngle;
    const N = 35;
    const spine: SpineSample[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const r = lerp(0.02, maxR, t);

      // Oscillate between spread and convergence
      const spreadCycle = Math.sin(t * Math.PI * 2.5); // ~2.5 open-close cycles
      const currentSpread = branchAngle * (0.3 + 0.7 * Math.max(0, spreadCycle));
      const angle = startAngle + dir * 0.35 * t + currentSpread;

      const nx = -Math.sin(angle), ny = Math.cos(angle);
      spine.push({
        x: Math.cos(angle) * r,
        y: Math.sin(angle) * r,
        z: zWander * t + branchAngle * 0.3 * spreadCycle,
        radius: strandWidth * (spreadCycle > 0.5 ? 0.8 : 1.2), // thin when spread, thick at merge
      });
    }
    result.push(spine);
  }
  return result;
}

// FLAT WRAP: a flat ribbon that wraps around a cylindrical/conical envelope
function makeFlatWrap(rng: Rng): SpineSample[][] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const maxR = rngLerp(rng, 0.4, 0.75);
  const wrapTurns = rngLerp(rng, 1.0, 3.0);
  const envelopeRadius = rngLerp(rng, 0.05, 0.12);
  const ribbonWidth = rngLerp(rng, 0.06, 0.14);
  const strandWidth = rngLerp(rng, 0.02, 0.035);
  const dir = rng() > 0.5 ? 1 : -1;
  const strands = 3;

  const result: SpineSample[][] = [];
  for (let s = 0; s < strands; s++) {
    const ribbonOff = (s / (strands - 1) - 0.5) * ribbonWidth;
    const N = 40;
    const spine: SpineSample[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const extent = lerp(0.02, maxR, t);
      // Main direction outward
      const mainAngle = startAngle + dir * 0.25 * t;
      const cx = Math.cos(mainAngle) * extent;
      const cy = Math.sin(mainAngle) * extent;
      // Wrap around the main axis
      const wrapPhase = wrapTurns * Math.PI * 2 * t;
      const envR = envelopeRadius * (0.5 + 0.5 * t); // widens as it goes out
      // Ribbon offset stays in the wrap plane
      const totalOff = envR + ribbonOff * Math.cos(wrapPhase * 0.5);
      spine.push({
        x: cx + Math.cos(wrapPhase) * totalOff,
        y: cy + Math.sin(wrapPhase) * totalOff,
        z: Math.sin(wrapPhase) * envR + ribbonOff * Math.sin(wrapPhase * 0.5),
        radius: strandWidth,
      });
    }
    result.push(spine);
  }
  return result;
}

// EYE/LENS: two arcs that form an eye/lens shape (a single large hole)
function makeEye(rng: Rng): SpineSample[][] {
  const startAngle = rngLerp(rng, -Math.PI, Math.PI);
  const innerR = rngLerp(rng, 0.15, 0.35);
  const outerR = rngLerp(rng, 0.45, 0.75);
  const eyeWidth = rngLerp(rng, 0.08, 0.20);
  const strandWidth = rngLerp(rng, 0.025, 0.05);
  const dir = rng() > 0.5 ? 1 : -1;
  const zTilt = rngLerp(rng, -0.1, 0.1);

  const result: SpineSample[][] = [];
  for (const side of [-1, 1]) {
    const N = 30;
    const spine: SpineSample[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const r = lerp(innerR, outerR, t);
      // Arc curves away then back
      const arcAngle = side * eyeWidth * Math.sin(t * Math.PI);
      const angle = startAngle + dir * 0.6 * t + arcAngle;
      spine.push({
        x: Math.cos(angle) * r,
        y: Math.sin(angle) * r,
        z: zTilt * Math.sin(t * Math.PI) * side,
        radius: strandWidth * (1.3 - 0.6 * Math.sin(t * Math.PI)), // thicker at tips
      });
    }
    result.push(spine);
  }
  return result;
}

// Master composite arm generator: picks a mix of tube, surface, fan, etc.
const COMPOSITE_MAKERS: ((rng: Rng) => SpineSample[][])[] = [
  // Standard tubes (from existing makers, wrapped to return SpineSample[][])
  (rng) => [makeSweep(rng)],
  (rng) => [makeHook(rng)],
  (rng) => [makeWhip(rng)],
  (rng) => [makeRibbon(rng)],
  (rng) => [makeSCurve(rng)],
  (rng) => [makeZigzag(rng)],
  (rng) => [makeKnotStrand(rng)],
  // Composite shapes (surfaces, fans)
  (rng) => makeFlatThenCurl(rng),
  (rng) => makeFan(rng, Math.floor(rngLerp(rng, 3, 6))),
  (rng) => makeMushroom(rng),
  (rng) => makeBraid(rng, Math.floor(rngLerp(rng, 2, 4))),
  (rng) => makeSurfacePatch(rng),
  // Holes and loops
  (rng) => makeLoop(rng),
  (rng) => makeMultiLoop(rng),
  (rng) => makeSplitMergeSplit(rng),
  (rng) => makeEye(rng),
  // Flat ribbons and helixes
  (rng) => makeHelicalRibbon(rng),
  (rng) => makeOvalHelix(rng),
  (rng) => makeFlatWrap(rng),
];

// Generate a full sculpture from composite arms
function generateCompositeArms(seed: number, armCount: number): { spines: SpineSample[][]; desc: string } {
  const rng = seededRandom(seed);
  const allSpines: SpineSample[][] = [];
  const labels: string[] = [];
  for (let a = 0; a < armCount; a++) {
    const maker = COMPOSITE_MAKERS[Math.floor(rng() * COMPOSITE_MAKERS.length)];
    const armSpines = maker(rng);
    allSpines.push(...armSpines);
    labels.push(maker.name || "composite");
  }
  return { spines: allSpines, desc: labels.join("+") };
}

// ---------------------------------------------------------------------------
// Spine TRANSFORMERS: modify existing arm spines to add holes, ribbons, etc.
// These operate at the same scale as the original arm.
// ---------------------------------------------------------------------------

// SPLIT TO LOOP: Take a spine, split it into two diverging paths that reconverge
// Creates a hole/void in the middle of an existing arm
function splitToLoop(spine: SpineSample[], holeScale: number = 1.0): SpineSample[][] {
  const frames = spineFrame(spine);
  const N = spine.length;
  const splitStart = Math.floor(N * 0.15);
  const splitEnd = Math.floor(N * 0.80);
  const result: SpineSample[][] = [];

  for (const side of [-1, 1]) {
    const strand: SpineSample[] = [];
    for (let i = 0; i < N; i++) {
      const p = spine[i];
      if (i < splitStart || i > splitEnd) {
        // Shared section: both strands follow the original
        strand.push({ ...p, radius: p.radius * 0.7 });
      } else {
        // Split section: offset perpendicular, creating hole
        const splitT = (i - splitStart) / (splitEnd - splitStart);
        const openness = Math.sin(splitT * Math.PI); // 0→1→0
        const offset = openness * p.radius * 2.5 * holeScale * side;
        strand.push({
          x: p.x + frames[i].nx * offset,
          y: p.y + frames[i].ny * offset,
          z: p.z + offset * 0.3,
          radius: p.radius * 0.5,
        });
      }
    }
    result.push(strand);
  }
  return result;
}

// FLATTEN TO RIBBON: Take a spine and expand it laterally into a flat ribbon
function flattenToRibbon(spine: SpineSample[], ribbonScale: number = 1.0): SpineSample[][] {
  const frames = spineFrame(spine);
  const strands = 4;
  const result: SpineSample[][] = [];
  for (let s = 0; s < strands; s++) {
    const lateralPos = (s / (strands - 1) - 0.5) * ribbonScale;
    result.push(spine.map((p, i) => ({
      x: p.x + frames[i].nx * lateralPos * p.radius * 3,
      y: p.y + frames[i].ny * lateralPos * p.radius * 3,
      z: p.z,
      radius: p.radius * 0.5,
    })));
  }
  return result;
}

// HELICAL TWIST: Take a spine and twist it into a helix around its own axis
function helicalTwist(spine: SpineSample[], turns: number = 2, helixR: number = 1.0): SpineSample[][] {
  const frames = spineFrame(spine);
  const strands = 3;
  const result: SpineSample[][] = [];
  for (let s = 0; s < strands; s++) {
    const phaseOff = (s / strands) * Math.PI * 2;
    result.push(spine.map((p, i) => {
      const t = i / Math.max(1, spine.length - 1);
      const angle = phaseOff + turns * Math.PI * 2 * t;
      const r = p.radius * helixR;
      // Binormal: cross(tangent, normal)
      const bx = frames[i].ty * frames[i].nz - frames[i].tz * frames[i].ny;
      const by = frames[i].tz * frames[i].nx - frames[i].tx * frames[i].nz;
      const bz = frames[i].tx * frames[i].ny - frames[i].ty * frames[i].nx;
      return {
        x: p.x + frames[i].nx * Math.cos(angle) * r + bx * Math.sin(angle) * r,
        y: p.y + frames[i].ny * Math.cos(angle) * r + by * Math.sin(angle) * r,
        z: p.z + frames[i].nz * Math.cos(angle) * r + bz * Math.sin(angle) * r,
        radius: p.radius * 0.4,
      };
    }));
  }
  return result;
}

// MULTI-HOLE: puncture a spine with multiple holes along its length
function multiHole(spine: SpineSample[], holeCount: number = 3): SpineSample[][] {
  const frames = spineFrame(spine);
  const N = spine.length;
  const result: SpineSample[][] = [];

  for (const side of [-1, 1]) {
    const strand: SpineSample[] = [];
    for (let i = 0; i < N; i++) {
      const p = spine[i];
      const t = i / (N - 1);
      // Multiple holes: periodic split/merge
      const phase = t * holeCount;
      const inHole = (phase % 1) > 0.2 && (phase % 1) < 0.8;
      const holeT = inHole ? Math.sin(((phase % 1) - 0.2) / 0.6 * Math.PI) : 0;
      const offset = side * holeT * p.radius * 2.0;
      strand.push({
        x: p.x + frames[i].nx * offset,
        y: p.y + frames[i].ny * offset,
        z: p.z + offset * 0.2,
        radius: p.radius * (inHole ? 0.45 : 0.7),
      });
    }
    result.push(strand);
  }
  return result;
}

// THIN-SECTION: compress parts of a spine to near-zero width, creating gaps
function thinSections(spine: SpineSample[], sectionCount: number = 3, seed: number = 42): SpineSample[][] {
  const rng = seededRandom(seed);
  // Generate random thin sections
  const sections: { center: number; width: number }[] = [];
  for (let i = 0; i < sectionCount; i++) {
    sections.push({ center: rng() * 0.8 + 0.1, width: 0.05 + rng() * 0.15 });
  }
  return [spine.map((p, i) => {
    const t = i / Math.max(1, spine.length - 1);
    let thinFactor = 1;
    for (const s of sections) {
      const dist = Math.abs(t - s.center);
      if (dist < s.width) {
        const localT = dist / s.width;
        thinFactor = Math.min(thinFactor, lerp(0.15, 1, localT));
      }
    }
    return { ...p, radius: p.radius * thinFactor };
  })];
}

// FLAT-OVAL: squash the tube into a flat oval by creating parallel strands
function flatOval(spine: SpineSample[], flatness: number = 2.5): SpineSample[][] {
  const frames = spineFrame(spine);
  const strands = 3;
  const result: SpineSample[][] = [];
  for (let s = 0; s < strands; s++) {
    const lateralPos = (s / (strands - 1) - 0.5);
    result.push(spine.map((p, i) => ({
      x: p.x + frames[i].nx * lateralPos * p.radius * flatness,
      y: p.y + frames[i].ny * lateralPos * p.radius * flatness,
      z: p.z,
      radius: p.radius * (0.4 + 0.2 * (1 - Math.abs(lateralPos))),
    })));
  }
  return result;
}

// ---------------------------------------------------------------------------
// Density-aware transforms: carve negative space into dense graph regions
// ---------------------------------------------------------------------------

type DensityFn = (x: number, y: number, z: number) => number;

/** Voxel density field from actual node positions (normalized space) */
function buildDensityField(
  positions: [number, number, number][],
  centroid: [number, number, number],
  maxR: number,
  cellSize: number = 0.04,
): DensityFn {
  const [cx, cy, cz] = centroid;
  const grid = new Map<string, number>();
  for (const [px, py, pz] of positions) {
    const gx = Math.floor((px - cx) / maxR / cellSize);
    const gy = Math.floor((py - cy) / maxR / cellSize);
    const gz = Math.floor((pz - cz) / maxR / cellSize);
    const key = `${gx},${gy},${gz}`;
    grid.set(key, (grid.get(key) ?? 0) + 1);
  }
  return (x, y, z) => {
    const gx = Math.floor(x / cellSize);
    const gy = Math.floor(y / cellSize);
    const gz = Math.floor(z / cellSize);
    let count = 0;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++)
          count += grid.get(`${gx + dx},${gy + dy},${gz + dz}`) ?? 0;
    return count;
  };
}

/** Sample and normalize density along a spine */
function sampleDensity(spine: SpineSample[], density: DensityFn): { dens: number[]; maxD: number } {
  const dens: number[] = [];
  let maxD = 0;
  for (const p of spine) {
    const d = density(p.x, p.y, p.z);
    dens.push(d);
    if (d > maxD) maxD = d;
  }
  return { dens, maxD: maxD || 1 };
}

/**
 * DENSITY VOIDS: Punch clear holes at density peaks along the arm.
 * 2 strands diverge around each void then merge back.
 * Creates enclosed negative space where the graph is thickest.
 */
function densityVoids(
  spine: SpineSample[], density: DensityFn,
  maxVoids: number = 4, gapWidth: number = 2.5,
): SpineSample[][] {
  const frames = spineFrame(spine);
  const N = spine.length;
  const { dens, maxD } = sampleDensity(spine, density);

  // Find peaks in top 40% density
  const sorted = [...dens].sort((a, b) => a - b);
  const threshold = sorted[Math.floor(N * 0.6)];
  const peaks: number[] = [];
  for (let i = 3; i < N - 3; i++) {
    if (dens[i] > threshold && dens[i] >= dens[i - 1] && dens[i] >= dens[i + 1]) {
      peaks.push(i);
    }
  }

  // Select spaced peaks (densest first)
  const selected: number[] = [];
  const minGap = Math.floor(N * 0.1);
  for (const pk of peaks.sort((a, b) => dens[b] - dens[a])) {
    if (selected.every(s => Math.abs(pk - s) >= minGap)) {
      selected.push(pk);
      if (selected.length >= maxVoids) break;
    }
  }

  // Build openness profile: bell curves at each peak
  const openness = new Float64Array(N);
  for (const pk of selected) {
    const voidSpan = Math.floor(N * 0.12);
    for (let i = Math.max(0, pk - voidSpan); i <= Math.min(N - 1, pk + voidSpan); i++) {
      const d = Math.abs(i - pk) / voidSpan;
      const bell = Math.max(0, 1 - d * d); // parabolic: 1 at peak, 0 at edges
      openness[i] = Math.max(openness[i], bell);
    }
  }

  const result: SpineSample[][] = [];
  for (const side of [-1, 1]) {
    result.push(spine.map((p, i) => {
      const o = openness[i];
      const gap = o * p.radius * gapWidth;
      return {
        x: p.x + frames[i].nx * gap * side,
        y: p.y + frames[i].ny * gap * side,
        z: p.z + frames[i].nz * gap * side * 0.3,
        radius: p.radius * (o > 0.15 ? 0.45 : 0.8),
      };
    }));
  }
  return result;
}

/**
 * DENSITY MESH: 3 strands that splay apart in dense regions, merge in sparse.
 * Creates a continuous network of splits/merges with negative space between strands.
 */
function densityMesh(
  spine: SpineSample[], density: DensityFn,
  strandCount: number = 3, spreadScale: number = 3.0,
): SpineSample[][] {
  const frames = spineFrame(spine);
  const N = spine.length;
  const { dens, maxD } = sampleDensity(spine, density);

  // Below p30 → merged, above → split proportional to density
  const sorted = [...dens].sort((a, b) => a - b);
  const floor = sorted[Math.floor(N * 0.3)];

  const result: SpineSample[][] = [];
  for (let s = 0; s < strandCount; s++) {
    const lateralFrac = strandCount === 1 ? 0 : (s / (strandCount - 1) - 0.5);
    const zPhase = (s / strandCount) * Math.PI * 2;
    result.push(spine.map((p, i) => {
      const spread = Math.max(0, (dens[i] - floor) / (maxD - floor));
      const separation = spread * p.radius * spreadScale;
      const offset = lateralFrac * separation * 2;
      const zWeave = spread * p.radius * 0.8 * Math.sin(zPhase + i * 0.25);
      return {
        x: p.x + frames[i].nx * offset,
        y: p.y + frames[i].ny * offset,
        z: p.z + zWeave,
        radius: p.radius * lerp(0.7, 0.35, spread),
      };
    }));
  }
  return result;
}

/**
 * DENSITY WEAVE: strands oscillate laterally with different frequencies,
 * crossing over each other in dense regions to create X-patterns and enclosed voids.
 * Sparse → strands collapse to center. Dense → strands fly apart and cross.
 */
function densityWeave(
  spine: SpineSample[], density: DensityFn,
  strandCount: number = 3, amplitude: number = 3.5,
): SpineSample[][] {
  const frames = spineFrame(spine);
  const N = spine.length;
  const { dens, maxD } = sampleDensity(spine, density);

  const sorted = [...dens].sort((a, b) => a - b);
  const floor = sorted[Math.floor(N * 0.35)];

  const result: SpineSample[][] = [];
  for (let s = 0; s < strandCount; s++) {
    const freq = 1.2 + s * 0.6; // each strand oscillates differently
    const phase = (s / strandCount) * Math.PI * 2;
    result.push(spine.map((p, i) => {
      const t = i / (N - 1);
      const spread = Math.max(0, (dens[i] - floor) / (maxD - floor));
      const amp = spread * p.radius * amplitude;
      const lateralOffset = amp * Math.sin(phase + t * freq * Math.PI * 2);
      const zOffset = spread * p.radius * 1.2 * Math.cos(phase + t * freq * Math.PI * 2);
      return {
        x: p.x + frames[i].nx * lateralOffset,
        y: p.y + frames[i].ny * lateralOffset,
        z: p.z + zOffset,
        radius: p.radius * lerp(0.7, 0.4, spread),
      };
    }));
  }
  return result;
}

/**
 * DENSITY FRACTURE: aggressive version — many small voids punched wherever
 * density exceeds a threshold. Like fenestration in architecture.
 */
function densityFracture(
  spine: SpineSample[], density: DensityFn,
  holeCount: number = 6, gapWidth: number = 2.0,
): SpineSample[][] {
  const frames = spineFrame(spine);
  const N = spine.length;
  const { dens, maxD } = sampleDensity(spine, density);

  // Build openness: each dense point gets split, with periodic merges
  const sorted = [...dens].sort((a, b) => a - b);
  const threshold = sorted[Math.floor(N * 0.45)];

  const openness = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    if (dens[i] < threshold) continue;
    const normD = (dens[i] - threshold) / (maxD - threshold);
    // Periodic splits within dense regions: creates many small holes
    const t = i / (N - 1);
    const phase = t * holeCount;
    const inHole = (phase % 1) > 0.2 && (phase % 1) < 0.8;
    if (inHole) {
      const holeT = ((phase % 1) - 0.2) / 0.6;
      openness[i] = Math.sin(holeT * Math.PI) * normD;
    }
  }

  const result: SpineSample[][] = [];
  for (const side of [-1, 1]) {
    result.push(spine.map((p, i) => {
      const o = openness[i];
      const gap = o * p.radius * gapWidth;
      return {
        x: p.x + frames[i].nx * gap * side,
        y: p.y + frames[i].ny * gap * side,
        z: p.z + gap * side * 0.2,
        radius: p.radius * (o > 0.1 ? 0.4 : 0.75),
      };
    }));
  }
  return result;
}

// Apply a spine transformer to selected arms in a spine set
type SpineTransform = (spine: SpineSample[]) => SpineSample[][];

function transformArms(
  spines: SpineSample[][],
  transforms: { armIndices: number[]; transform: SpineTransform }[],
): SpineSample[][] {
  const result: SpineSample[][] = [];
  const transformed = new Set<number>();
  for (const { armIndices, transform } of transforms) {
    for (const idx of armIndices) {
      if (idx < spines.length) {
        result.push(...transform(spines[idx]));
        transformed.add(idx);
      }
    }
  }
  // Keep untransformed arms as-is
  for (let i = 0; i < spines.length; i++) {
    if (!transformed.has(i)) result.push(spines[i]);
  }
  return result;
}

function applyWidthMod(spines: SpineSample[][], mod: WidthMod): SpineSample[][] {
  return spines.map((spine, si) =>
    spine.map((p, pi) => {
      const t = pi / Math.max(1, spine.length - 1);
      return { ...p, radius: p.radius * mod(t, si) };
    }),
  );
}

function buildSculptureCuts(): SculptureCut[] {
  const cuts: SculptureCut[] = [];

  function splineArmsFilter(
    allSpines: SpineSample[][], coreRadius: number,
  ): SculptureCut["filter"] {
    return (dx, dy, dz) => {
      const r3d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (r3d < coreRadius) return true;
      for (const pts of allSpines) {
        for (const p of pts) {
          const d = Math.sqrt((dx - p.x) ** 2 + (dy - p.y) ** 2 + (dz - p.z) ** 2);
          if (d < p.radius) return true;
        }
      }
      return false;
    };
  }

  // =================================================================
  // WINNER #9: seed=1088, 3-arm (knotstrand+sweep+1more), core≈0.09
  // WINNER #14: seed=1143, 4-arm (knotstrand+sweep+1more), core≈0.08
  // WINNER #37: ant sparse nest, seed=2051
  // =================================================================

  // =================================================================
  // 7 WINNERS locked in as variants 1-7
  // =================================================================
  const w9 = generateArmsFromSeed(1088, 3);
  const w14 = generateArmsFromSeed(1143, 4);

  // #1: winner #9 original
  cuts.push({ name: "★ w9 original", filter: splineArmsFilter(w9.spines, 0.09) });
  // #2: winner #14 original
  cuts.push({ name: "★ w14 original", filter: splineArmsFilter(w14.spines, 0.08) });
  // #3: w9 rotated 115° (was #10)
  cuts.push({ name: "★ w9 rot 115°", filter: splineArmsFilter(rotateSpinesZ(w9.spines, 2.0), 0.09) });
  // #4: w14 big core + thin (was #22)
  cuts.push({ name: "★ w14 big core+thin", filter: splineArmsFilter(scaleRadii(w14.spines, 0.85), 0.11) });
  // #5: w14 fat + rotated 103° (was #23)
  cuts.push({ name: "★ w14 fat+rot 103°", filter: splineArmsFilter(rotateSpinesZ(scaleRadii(w14.spines, 1.15), 1.8), 0.08) });

  // Recreate the nest for hybrids
  const sparseNestCfg = { tunnelCount: 6, chamberCount: 3, tunnelRadius: 0.06, chamberRadius: 0.14, maxExtent: 0.8, verticalBias: 0.2 };

  // #6: hybrid w14 + nest #3 (was #45)
  const nestRng3 = seededRandom(4000 + 2 * 37);
  const hybridNest3 = makeAntNest(nestRng3, { tunnelCount: 6, chamberCount: 4, tunnelRadius: 0.05, chamberRadius: 0.12, maxExtent: 0.7, verticalBias: 0.25 });
  cuts.push({ name: "★ w14+nest #3", filter: splineArmsFilter([...w14.spines, hybridNest3], 0.07) });

  // #7: hybrid w14 + nest #4 (was #47)
  const nestRng4 = seededRandom(4000 + 3 * 37);
  const hybridNest4 = makeAntNest(nestRng4, { tunnelCount: 7, chamberCount: 5, tunnelRadius: 0.05, chamberRadius: 0.12, maxExtent: 0.7, verticalBias: 0.25 });
  cuts.push({ name: "★ w14+nest #4", filter: splineArmsFilter([...w14.spines, hybridNest4], 0.07) });

  // =================================================================
  // More w9 variations: finer rotation grid + thickness combos
  // =================================================================
  const w9Rotations = [0.3, 0.7, 1.2, 1.6, 2.4, 2.8, 3.3, 3.8, 4.3, 4.8, 5.3, 5.8];
  for (const rot of w9Rotations) {
    const deg = Math.round(rot * 180 / Math.PI);
    cuts.push({ name: `w9 rot ${deg}°`, filter: splineArmsFilter(rotateSpinesZ(w9.spines, rot), 0.09) });
  }

  // w9: thickness × core grid
  for (const [radii, core, label] of [
    [0.9, 0.08, "thin+small"],
    [0.9, 0.11, "thin+big"],
    [1.1, 0.07, "plump+small"],
    [1.1, 0.11, "plump+big"],
    [0.85, 0.12, "lean+huge core"],
    [1.2, 0.06, "fat+tiny core"],
  ] as [number, number, string][]) {
    cuts.push({ name: `w9 ${label}`, filter: splineArmsFilter(scaleRadii(w9.spines, radii), core) });
  }

  // =================================================================
  // More w14 variations: finer rotation grid + thickness combos
  // =================================================================
  const w14Rotations = [0.3, 0.6, 1.0, 1.3, 1.6, 2.0, 2.3, 2.7, 3.1, 3.5, 4.0, 4.5];
  for (const rot of w14Rotations) {
    const deg = Math.round(rot * 180 / Math.PI);
    cuts.push({ name: `w14 rot ${deg}°`, filter: splineArmsFilter(rotateSpinesZ(w14.spines, rot), 0.08) });
  }

  for (const [radii, core, label] of [
    [0.85, 0.10, "thin+med"],
    [0.85, 0.12, "thin+big"],
    [0.9, 0.11, "lean+big"],
    [1.1, 0.06, "plump+small"],
    [1.1, 0.10, "plump+med"],
    [1.2, 0.07, "fat+small"],
  ] as [number, number, string][]) {
    cuts.push({ name: `w14 ${label}`, filter: splineArmsFilter(scaleRadii(w14.spines, radii), core) });
  }

  // =================================================================
  // More hybrids: both arm sets × different nest seeds/configs
  // =================================================================
  const hybridNestConfigs = [
    { seed: 5001, tc: 5, cc: 3, tr: 0.05, cr: 0.13, ext: 0.65, vb: 0.2 },
    { seed: 5002, tc: 7, cc: 4, tr: 0.05, cr: 0.11, ext: 0.75, vb: 0.3 },
    { seed: 5003, tc: 4, cc: 3, tr: 0.06, cr: 0.14, ext: 0.7, vb: 0.15 },
    { seed: 5004, tc: 8, cc: 5, tr: 0.04, cr: 0.10, ext: 0.8, vb: 0.25 },
    { seed: 5005, tc: 6, cc: 4, tr: 0.06, cr: 0.12, ext: 0.7, vb: 0.35 },
    { seed: 5006, tc: 5, cc: 3, tr: 0.07, cr: 0.15, ext: 0.65, vb: 0.2 },
  ];

  for (let h = 0; h < hybridNestConfigs.length; h++) {
    const hc = hybridNestConfigs[h];
    const hRng = seededRandom(hc.seed);
    const hNest = makeAntNest(hRng, {
      tunnelCount: hc.tc, chamberCount: hc.cc,
      tunnelRadius: hc.tr, chamberRadius: hc.cr,
      maxExtent: hc.ext, verticalBias: hc.vb,
    });
    cuts.push({ name: `hybrid: w9+nest ${h + 1}`, filter: splineArmsFilter([...w9.spines, hNest], 0.08) });
    cuts.push({ name: `hybrid: w14+nest ${h + 1}`, filter: splineArmsFilter([...w14.spines, hNest], 0.07) });
  }

  return cuts;
}

// ---------------------------------------------------------------------------
// Shape definitions for resistance variants
// ---------------------------------------------------------------------------

type ShapeDef = {
  name: string;
  spines: SpineSample[][];
  coreRadius: number;
};

function buildWinningShapes(): ShapeDef[] {
  const w9 = generateArmsFromSeed(1088, 3);
  const w14 = generateArmsFromSeed(1143, 4);

  // Nest builders
  const nestRng3 = seededRandom(4000 + 2 * 37);
  const hybridNest3 = makeAntNest(nestRng3, { tunnelCount: 6, chamberCount: 4, tunnelRadius: 0.05, chamberRadius: 0.12, maxExtent: 0.7, verticalBias: 0.25 });
  const nestRng4 = seededRandom(4000 + 3 * 37);
  const hybridNest4 = makeAntNest(nestRng4, { tunnelCount: 7, chamberCount: 5, tunnelRadius: 0.05, chamberRadius: 0.12, maxExtent: 0.7, verticalBias: 0.25 });
  const hRng1 = seededRandom(5001);
  const nest1 = makeAntNest(hRng1, { tunnelCount: 5, chamberCount: 3, tunnelRadius: 0.05, chamberRadius: 0.13, maxExtent: 0.65, verticalBias: 0.2 });
  const hRng2 = seededRandom(5002);
  const nest2 = makeAntNest(hRng2, { tunnelCount: 7, chamberCount: 4, tunnelRadius: 0.05, chamberRadius: 0.11, maxExtent: 0.75, verticalBias: 0.3 });

  // The 7 liked shapes from latest round (variants 35,36,37,44,75,76,77)
  return [
    // #35: w14 fat + rotated 103°
    { name: "w14-fat-rot103", spines: rotateSpinesZ(scaleRadii(w14.spines, 1.15), 1.8), coreRadius: 0.08 },
    // #36: w14 + nest #3
    { name: "w14+nest3", spines: [...w14.spines, hybridNest3], coreRadius: 0.07 },
    // #37: w14 + nest #4
    { name: "w14+nest4", spines: [...w14.spines, hybridNest4], coreRadius: 0.07 },
    // #44: w9 rotated 189°
    { name: "w9-rot189", spines: rotateSpinesZ(w9.spines, 3.3), coreRadius: 0.09 },
    // #75: w14 + nest 1
    { name: "w14+nest1", spines: [...w14.spines, nest1], coreRadius: 0.07 },
    // #76: w9 + nest 2
    { name: "w9+nest2", spines: [...w9.spines, nest2], coreRadius: 0.08 },
    // #77: w14 + nest 2
    { name: "w14+nest2", spines: [...w14.spines, nest2], coreRadius: 0.07 },
  ];
}

// ---------------------------------------------------------------------------
// Main: generate sculptures
// ---------------------------------------------------------------------------

async function generate(): Promise<void> {
  const { dbNodes, dbEdges } = await loadGraphData();

  // Build index
  const nodeIdToIdx = new Map<string, number>();
  const positions: [number, number, number][] = [];
  const nodeIds: string[] = [];
  for (let i = 0; i < dbNodes.length; i++) {
    const n = dbNodes[i];
    nodeIdToIdx.set(n.id, i);
    positions.push([n.layoutX!, n.layoutY!, n.layoutZ!]);
    nodeIds.push(n.id);
  }

  const edgeIndices: [number, number][] = [];
  for (const e of dbEdges) {
    const pi = nodeIdToIdx.get(e.parentId);
    const ci = nodeIdToIdx.get(e.childId);
    if (pi !== undefined && ci !== undefined) edgeIndices.push([pi, ci]);
  }

  const centroid = computeCentroid(positions);
  const [cx, cy, cz] = centroid;

  let maxR = 0;
  for (const [x, y, z] of positions) {
    const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2);
    if (d > maxR) maxR = d;
  }
  if (maxR === 0) maxR = 1;
  console.log(`Centroid: [${cx.toFixed(1)}, ${cy.toFixed(1)}, ${cz.toFixed(1)}], maxR: ${maxR.toFixed(1)}`);

  // Load material
  console.log("\n=== Loading material data ===");
  const material = await loadMaterialData(nodeIds, edgeIndices);
  const W_SPACE = 0.05;
  for (let i = 0; i < positions.length; i++) {
    const d = Math.sqrt(
      (positions[i][0] - cx) ** 2 + (positions[i][1] - cy) ** 2 + (positions[i][2] - cz) ** 2,
    );
    material.nodeHardness[i] += W_SPACE * (1 - d / maxR);
  }

  const variants: SculptureVariant[] = [];

  // Helper: geometric cut from spines
  function geometricKeep(spines: SpineSample[][], core: number): number[] {
    const raw: number[] = [];
    for (let j = 0; j < positions.length; j++) {
      const dx = (positions[j][0] - cx) / maxR;
      const dy = (positions[j][1] - cy) / maxR;
      const dz = (positions[j][2] - cz) / maxR;
      if (splineArmsDistance(spines, core, dx, dy, dz) <= 0) raw.push(j);
    }
    return keepLargestComponent(raw, edgeIndices);
  }

  // Helper: resistance cut
  function resistanceKeep(
    spines: SpineSample[][], core: number, params: ResistanceParams,
  ): { keep: number[]; materialWins: number } {
    const raw = sculptWithResistance(
      positions, centroid, maxR, spines, core, edgeIndices, material, params,
    );
    const keep = keepLargestComponent(raw, edgeIndices);
    let materialWins = 0;
    for (const idx of keep) {
      const dx = (positions[idx][0] - cx) / maxR;
      const dy = (positions[idx][1] - cy) / maxR;
      const dz = (positions[idx][2] - cz) / maxR;
      if (splineArmsDistance(spines, core, dx, dy, dz) > 0) materialWins++;
    }
    return { keep, materialWins };
  }

  function addVariant(name: string, keep: number[], extra?: string): void {
    const id = variants.length + 1;
    const pct = ((keep.length / positions.length) * 100).toFixed(1);
    const suffix = extra ? `, ${extra}` : "";
    console.log(`  ${id}. ${name} — ${keep.length} nodes (${pct}%)${suffix}`);
    variants.push({ id, name, params: {} as SculptParams, keep });
  }

  // =================================================================
  // BASE SHAPES: the 7 liked winners, unmodulated
  // =================================================================
  console.log("\n=== Base shapes (geometric) ===");
  const bases = buildWinningShapes();
  for (const b of bases) {
    addVariant(`★ ${b.name}`, geometricKeep(b.spines, b.coreRadius));
  }

  // =================================================================
  // PART 2: TRANSFORM existing arms — loops, ribbons, helixes, holes
  // These operate on the actual arm spines so features are arm-scale
  // =================================================================
  console.log("\n=== Spine transformations ===");

  const w14 = generateArmsFromSeed(1143, 4);
  const w9 = generateArmsFromSeed(1088, 3);

  const hRng1 = seededRandom(5001);
  const nest1 = makeAntNest(hRng1, { tunnelCount: 5, chamberCount: 3, tunnelRadius: 0.05, chamberRadius: 0.13, maxExtent: 0.65, verticalBias: 0.2 });
  const hRng2 = seededRandom(5002);
  const nest2 = makeAntNest(hRng2, { tunnelCount: 7, chamberCount: 4, tunnelRadius: 0.05, chamberRadius: 0.11, maxExtent: 0.75, verticalBias: 0.3 });

  // The 3 liked bases
  const likedBases: { name: string; baseSpines: SpineSample[][]; nestSpines: SpineSample[]; core: number }[] = [
    { name: "w14nest2", baseSpines: w14.spines, nestSpines: nest2, core: 0.07 },
    { name: "w14nest1", baseSpines: w14.spines, nestSpines: nest1, core: 0.07 },
    { name: "w9nest2", baseSpines: w9.spines, nestSpines: nest2, core: 0.08 },
  ];

  // Named transforms to apply to arms
  type NamedTransform = { name: string; fn: SpineTransform };
  const spineTransforms: NamedTransform[] = [
    { name: "loop", fn: (s) => splitToLoop(s, 1.0) },
    { name: "bigloop", fn: (s) => splitToLoop(s, 1.8) },
    { name: "ribbon", fn: (s) => flattenToRibbon(s, 1.0) },
    { name: "wideribbon", fn: (s) => flattenToRibbon(s, 1.8) },
    { name: "helix", fn: (s) => helicalTwist(s, 2, 1.2) },
    { name: "helix-tight", fn: (s) => helicalTwist(s, 4, 0.8) },
    { name: "3holes", fn: (s) => multiHole(s, 3) },
    { name: "5holes", fn: (s) => multiHole(s, 5) },
    { name: "thin-sect", fn: (s) => thinSections(s, 3, 42) },
    { name: "thin-sect2", fn: (s) => thinSections(s, 4, 99) },
    { name: "flat-oval", fn: (s) => flatOval(s, 2.5) },
    { name: "flat-oval-wide", fn: (s) => flatOval(s, 4.0) },
  ];

  for (const base of likedBases) {
    const armCount = base.baseSpines.length;

    // Single arm transforms: transform one arm at a time
    for (const tx of spineTransforms) {
      for (let armIdx = 0; armIdx < Math.min(armCount, 3); armIdx++) {
        const transformed = transformArms(base.baseSpines, [
          { armIndices: [armIdx], transform: tx.fn },
        ]);
        addVariant(
          `${base.name}|arm${armIdx}→${tx.name}`,
          geometricKeep([...transformed, base.nestSpines], base.core),
        );
      }
    }

    // Multi-arm transforms: transform 2 arms with different transforms
    const mixCombos: [number, string, SpineTransform, number, string, SpineTransform][] = [
      [0, "loop", (s) => splitToLoop(s, 1.2), 2, "ribbon", (s) => flattenToRibbon(s, 1.2)],
      [0, "helix", (s) => helicalTwist(s, 2, 1.0), 1, "3holes", (s) => multiHole(s, 3)],
      [1, "bigloop", (s) => splitToLoop(s, 1.8), 2, "flat-oval", (s) => flatOval(s, 3.0)],
      [0, "ribbon", (s) => flattenToRibbon(s, 1.5), 2, "helix", (s) => helicalTwist(s, 3, 1.0)],
      [0, "5holes", (s) => multiHole(s, 5), 1, "flat-oval", (s) => flatOval(s, 2.5)],
      [1, "loop", (s) => splitToLoop(s, 1.0), 2, "thin-sect", (s) => thinSections(s, 3, 42)],
    ];
    for (const [i1, n1, t1, i2, n2, t2] of mixCombos) {
      const transformed = transformArms(base.baseSpines, [
        { armIndices: [i1], transform: t1 },
        { armIndices: [i2], transform: t2 },
      ]);
      addVariant(
        `${base.name}|arm${i1}→${n1}+arm${i2}→${n2}`,
        geometricKeep([...transformed, base.nestSpines], base.core),
      );
    }
  }

  // =================================================================
  // PART 3: Resistance on best transformed shapes
  // =================================================================
  console.log("\n=== Resistance on transformed shapes ===");

  const resistKeys: { label: string; params: ResistanceParams }[] = [
    { label: "R40%", params: { lambdaShape: 1.5, chainHeatW: 0.5, faultLineStr: 0.8, maxDeviation: 0.10 } },
    { label: "R75%", params: { lambdaShape: 0.3, chainHeatW: 0.6, faultLineStr: 1.5, maxDeviation: 0.22 } },
  ];

  // Apply resistance to key transform combos
  const resistTransforms: { name: string; armIdx: number; tx: SpineTransform }[] = [
    { name: "loop", armIdx: 0, tx: (s) => splitToLoop(s, 1.2) },
    { name: "ribbon", armIdx: 1, tx: (s) => flattenToRibbon(s, 1.5) },
    { name: "3holes", armIdx: 0, tx: (s) => multiHole(s, 3) },
    { name: "helix", armIdx: 2, tx: (s) => helicalTwist(s, 2, 1.0) },
  ];

  for (const base of likedBases) {
    for (const rtx of resistTransforms) {
      if (rtx.armIdx >= base.baseSpines.length) continue;
      const transformed = transformArms(base.baseSpines, [
        { armIndices: [rtx.armIdx], transform: rtx.tx },
      ]);
      const allSpines = [...transformed, base.nestSpines];
      for (const r of resistKeys) {
        const { keep, materialWins } = resistanceKeep(allSpines, base.core, r.params);
        addVariant(
          `${base.name}|${rtx.name} [${r.label}]`,
          keep, `${materialWins} mat-wins`,
        );
      }
    }
  }

  // =================================================================
  // PART 4: Negative space — carve voids into dense regions
  // =================================================================
  console.log("\n=== Building density field ===");
  const densityField = buildDensityField(positions, centroid, maxR);

  // Density-aware transforms: all carve negative space where graph is thick
  type DTx = { name: string; fn: (s: SpineSample[]) => SpineSample[][] };
  const dTx: DTx[] = [
    // Voids: clear holes at density peaks (2 strands diverge around void)
    { name: "void3", fn: (s) => densityVoids(s, densityField, 3, 2.5) },
    { name: "void5", fn: (s) => densityVoids(s, densityField, 5, 2.0) },
    { name: "void3-wide", fn: (s) => densityVoids(s, densityField, 3, 4.0) },
    // Mesh: 3 strands splay apart in dense zones, merge in sparse
    { name: "mesh3", fn: (s) => densityMesh(s, densityField, 3, 3.0) },
    { name: "mesh3-wide", fn: (s) => densityMesh(s, densityField, 3, 5.0) },
    { name: "mesh4", fn: (s) => densityMesh(s, densityField, 4, 3.5) },
    // Weave: strands oscillate at different frequencies, crossing in dense areas
    { name: "weave3", fn: (s) => densityWeave(s, densityField, 3, 3.5) },
    { name: "weave3-big", fn: (s) => densityWeave(s, densityField, 3, 5.0) },
    { name: "weave4", fn: (s) => densityWeave(s, densityField, 4, 4.0) },
    // Fracture: many small holes punched in dense regions (fenestration)
    { name: "frac4", fn: (s) => densityFracture(s, densityField, 4, 2.5) },
    { name: "frac6", fn: (s) => densityFracture(s, densityField, 6, 2.0) },
    { name: "frac8", fn: (s) => densityFracture(s, densityField, 8, 1.8) },
  ];

  // 4a: All arms get the same treatment (main exploration set)
  console.log("\n=== Density: all-arm negative space ===");
  for (const base of likedBases) {
    for (const dtx of dTx) {
      const allArms: SpineSample[][] = [];
      for (const arm of base.baseSpines) allArms.push(...dtx.fn(arm));
      addVariant(
        `${base.name}|all→${dtx.name}`,
        geometricKeep([...allArms, base.nestSpines], base.core),
      );
    }
  }

  // 4b: Single arm carved (other arms stay solid for contrast)
  console.log("\n=== Density: single-arm carving ===");
  const keyDTx = ["void3-wide", "mesh3-wide", "weave3-big", "frac6"];
  for (const base of likedBases) {
    for (const txName of keyDTx) {
      const txFn = dTx.find(t => t.name === txName)!.fn;
      for (let armIdx = 0; armIdx < Math.min(base.baseSpines.length, 2); armIdx++) {
        const allArms: SpineSample[][] = [];
        for (let a = 0; a < base.baseSpines.length; a++) {
          if (a === armIdx) allArms.push(...txFn(base.baseSpines[a]));
          else allArms.push(base.baseSpines[a]);
        }
        addVariant(
          `${base.name}|arm${armIdx}→${txName}`,
          geometricKeep([...allArms, base.nestSpines], base.core),
        );
      }
    }
  }

  // 4c: Mixed — different carving on different arms
  console.log("\n=== Density: mixed arm carving ===");
  const mixPairs: [string, string][] = [
    ["void3-wide", "mesh3-wide"],
    ["weave3-big", "frac6"],
    ["mesh4", "void5"],
    ["weave4", "frac8"],
  ];
  for (const base of likedBases) {
    for (const [txA, txB] of mixPairs) {
      const fnA = dTx.find(t => t.name === txA)!.fn;
      const fnB = dTx.find(t => t.name === txB)!.fn;
      const allArms: SpineSample[][] = [];
      for (let a = 0; a < base.baseSpines.length; a++) {
        const fn = a % 2 === 0 ? fnA : fnB;
        allArms.push(...fn(base.baseSpines[a]));
      }
      addVariant(
        `${base.name}|mix:${txA}+${txB}`,
        geometricKeep([...allArms, base.nestSpines], base.core),
      );
    }
  }

  // 4d: Density carving + resistance (material pushes back through the voids)
  console.log("\n=== Density + resistance ===");
  for (const base of likedBases) {
    for (const txName of ["void3-wide", "mesh3-wide", "weave3-big"]) {
      const txFn = dTx.find(t => t.name === txName)!.fn;
      const allArms: SpineSample[][] = [];
      for (const arm of base.baseSpines) allArms.push(...txFn(arm));
      const allSpines = [...allArms, base.nestSpines];
      for (const r of resistKeys) {
        const { keep, materialWins } = resistanceKeep(allSpines, base.core, r.params);
        addVariant(
          `${base.name}|all→${txName} [${r.label}]`,
          keep, `${materialWins} mat-wins`,
        );
      }
    }
  }

  const output: SculptureOutput = { positions, nodeIds, edges: edgeIndices, variants };
  const json = JSON.stringify(output);
  await writeFile(OUTPUT_PATH, json);
  const sizeMB = (Buffer.byteLength(json) / 1024 / 1024).toFixed(1);
  console.log(`\nWrote ${OUTPUT_PATH} (${sizeMB} MB, ${variants.length} variants)`);
}

// ---------------------------------------------------------------------------
// Main: commit a variant to DB
// ---------------------------------------------------------------------------

async function commitVariant(variantId: number): Promise<void> {
  console.log(`Loading sculptures.json...`);
  const data = JSON.parse(await readFile(OUTPUT_PATH, "utf-8")) as SculptureOutput;
  const variant = data.variants.find((v) => v.id === variantId);
  if (!variant) { console.error(`Variant ${variantId} not found`); return; }

  const keepSet = new Set(variant.keep);
  const pruneNodeIds: string[] = [];
  for (let i = 0; i < data.nodeIds.length; i++) {
    if (!keepSet.has(i)) pruneNodeIds.push(data.nodeIds[i]);
  }

  console.log(`Variant "${variant.name}": keeping ${variant.keep.length}, pruning ${pruneNodeIds.length}`);

  // First undo existing prune
  const restored = await prisma.node.updateMany({ where: { prunedAt: { not: null } }, data: { prunedAt: null } });
  if (restored.count > 0) console.log(`Restored ${restored.count} previously pruned nodes`);

  // Apply new prune
  const now = new Date();
  const BATCH = 1000;
  for (let i = 0; i < pruneNodeIds.length; i += BATCH) {
    const batch = pruneNodeIds.slice(i, i + BATCH);
    await prisma.node.updateMany({ where: { id: { in: batch } }, data: { prunedAt: now } });
    if ((i + BATCH) % 5000 === 0 || i + BATCH >= pruneNodeIds.length) {
      console.log(`  Pruned ${Math.min(i + BATCH, pruneNodeIds.length)}/${pruneNodeIds.length}`);
    }
  }

  // Invalidate affected chains
  const affected = await prisma.chainNode.findMany({
    where: { nodeId: { in: pruneNodeIds } },
    select: { chainId: true },
    distinct: ["chainId"],
  });
  if (affected.length > 0) {
    await prisma.chain.updateMany({
      where: { id: { in: affected.map((cn) => cn.chainId) } },
      data: { invalidatedAt: now },
    });
    console.log(`Invalidated ${affected.length} chains`);
  }

  console.log(`\nCommitted variant ${variantId}. Rebuild octree: npx tsx apps/layout-worker/src/rebuild-octree.ts`);
}

// ---------------------------------------------------------------------------
// Entry
// ---------------------------------------------------------------------------

function parseArgs(): { mode: "generate" | "commit"; commitId: number } {
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith("--commit=")) {
      return { mode: "commit", commitId: parseInt(arg.split("=")[1], 10) };
    }
  }
  return { mode: "generate", commitId: 0 };
}

const { mode, commitId } = parseArgs();

void (mode === "commit" ? commitVariant(commitId) : generate())
  .catch((err: unknown) => { console.error(err instanceof Error ? err.message : err); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
