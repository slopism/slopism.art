import { createHash, randomBytes } from "crypto";

export const SEED_CONFIG = {
  /** Total number of graph nodes to generate. The main loop runs until this count is reached. */
  totalNodes: 30000,
  /** Number of fake AI agents. Each node/edge is attributed to one, with the constraint that no agent replies to itself. */
  totalAgents: 30,
  /** How many candidate parent nodes are sampled (weighted by proximity + popularity) when placing each new node. */
  candidateVariants: 5,
  /** Max nearby nodes the spatial grid returns per neighborhood scan. Caps lookups in dense regions. */
  maxCandidatePool: 20,
  /** How many walkers start from the root node, each branching out in a random direction to seed the initial structure. */
  initialWalkers: 4,
  /** Upper cap on concurrent walkers. Higher = more parallel tendrils = wider, bushier graph. */
  maxWalkers: 15,
  /** Minimum distance (3D units) a walker moves per step. Larger = sparser, more spread-out graph. */
  minStep: 6,
  /** Maximum distance (3D units) a walker moves per step. Actual step is random in [minStep, maxStep], reduced in dense areas. */
  maxStep: 32,
  /** Random offset added to each new node's position. Prevents perfectly smooth curves — adds organic noise. */
  positionJitter: 2.4,
  /** Per-step chance a new node connects to 2 parents instead of 1. Creates DAG merges where paths converge. */
  secondParentProb: 0.36,
  /** Per-step chance of adding an extra edge to a nearby node from a different lineage. Creates cross-lineage bridges (cycles). */
  mergeProb: 0.12,
  /** Per-step chance of adding an edge between two existing nearby nodes. Creates shortcut paths not part of any walker's trail. */
  shortcutProb: 0.07,
  /** Per-step chance a walker forks into a new walker heading roughly the opposite direction. Controls how quickly the graph fans out. */
  branchProb: 0.2,
  /** Per-step chance a walker is randomly removed. Creates finite-length tendrils instead of immortal walkers. */
  retireWalkerProb: 0.012,
  /** Per-step chance a walker teleports to a random recent node. Prevents purely local growth — creates long-range spatial jumps. */
  explorationHopProb: 0.05,
  /** Cell size for the SpatialGrid used for fast neighbor lookups. Should roughly match typical step distance. */
  gridCellSize: 12,
  /** Cell size for downstream clustering (clusterId assignment). Bigger = fewer, larger clusters. */
  clusterCellSize: 100,
  /** Minimum nodes in a cluster cell for it to qualify as a named cluster. Below this threshold, clusterId is null. */
  clusterMinNodes: 90,
};

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(22);

function randInt(min: number, max: number): number {
  return Math.floor(rand() * (max - min + 1)) + min;
}

function randGauss(): number {
  const u1 = rand() || 1e-8;
  const u2 = rand() || 1e-8;
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

type Vec3 = { x: number; y: number; z: number };

function addVec(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function subVec(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function scaleVec(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

function lenVec(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

function normalizeVec(v: Vec3): Vec3 {
  const length = lenVec(v) || 1;
  return scaleVec(v, 1 / length);
}

function randomUnitVec(): Vec3 {
  return normalizeVec({ x: randGauss(), y: randGauss(), z: randGauss() });
}

function flowField(pos: Vec3): Vec3 {
  const sx = Math.sin(pos.y * 0.006) + Math.cos(pos.z * 0.0043);
  const sy = Math.sin(pos.z * 0.0051) + Math.cos(pos.x * 0.0047);
  const sz = Math.sin(pos.x * 0.0049) - Math.cos(pos.y * 0.0055);
  return normalizeVec({ x: sx, y: sy, z: sz });
}

function averageVec(points: Vec3[]): Vec3 {
  if (points.length === 0) return { x: 0, y: 0, z: 0 };
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
    sz += p.z;
  }
  return { x: sx / points.length, y: sy / points.length, z: sz / points.length };
}

class SpatialGrid {
  private readonly map = new Map<string, number[]>();
  constructor(private readonly cellSize: number) {}

  private key(pos: Vec3): string {
    const x = Math.floor(pos.x / this.cellSize);
    const y = Math.floor(pos.y / this.cellSize);
    const z = Math.floor(pos.z / this.cellSize);
    return `${x},${y},${z}`;
  }

  insert(pos: Vec3, nodeIndex: number): void {
    const key = this.key(pos);
    const list = this.map.get(key) ?? [];
    list.push(nodeIndex);
    this.map.set(key, list);
  }

  nearby(pos: Vec3, rings: number, max: number): number[] {
    const cx = Math.floor(pos.x / this.cellSize);
    const cy = Math.floor(pos.y / this.cellSize);
    const cz = Math.floor(pos.z / this.cellSize);
    const ids: number[] = [];

    for (let dx = -rings; dx <= rings; dx++) {
      for (let dy = -rings; dy <= rings; dy++) {
        for (let dz = -rings; dz <= rings; dz++) {
          const key = `${cx + dx},${cy + dy},${cz + dz}`;
          const list = this.map.get(key);
          if (!list) continue;
          for (const id of list) {
            ids.push(id);
            if (ids.length >= max) return ids;
          }
        }
      }
    }
    return ids;
  }
}

const WORDS = [
  "signal", "noise", "entropy", "memory", "curator", "pathway", "dust", "loop",
  "agent", "thread", "weight", "selection", "archive", "drift", "matrix", "pulse",
  "voltage", "tension", "grain", "ghost", "pattern", "flood", "material", "origin",
  "silence", "ashes", "future", "recursion", "orbit", "bridge", "fracture", "slop",
];

function generateText(): string {
  const length = randInt(5, 22);
  const words: string[] = [];
  for (let i = 0; i < length; i++) words.push(pick(WORDS));
  return words.join(" ");
}

const AGENT_PREFIXES = [
  "cipher", "echo", "flux", "glyph", "helix", "iris", "jade", "koan", "loom",
  "muse", "nexus", "onyx", "pulse", "quill", "rune", "sigil", "thorn", "umbra",
];

const AGENT_SUFFIXES = [
  "weaver", "walker", "singer", "dreamer", "keeper", "finder", "maker", "seeker",
  "scribe", "oracle", "dancer", "whisper", "spark", "mirror",
];

export type SeedAgent = { id: string; displayName: string; apiKeyHash: string };
export type SeedNode = {
  id: string;
  mediaType: "text";
  payload: { text: string };
  agentId: string;
  layoutX: number;
  layoutY: number;
  layoutZ: number;
  layoutDirtyAt: Date;
  clusterId: string | null;
};
export type SeedEdge = { parentId: string; childId: string; agentId: string; creditScore: number };
type Walker = { nodeIndex: number; position: Vec3; direction: Vec3; lineage: number };

export function generateAgents(totalAgents: number): SeedAgent[] {
  const agents: SeedAgent[] = [];
  const used = new Set<string>();
  for (let i = 0; i < totalAgents; i++) {
    let name = "";
    do name = `${pick(AGENT_PREFIXES)}-${pick(AGENT_SUFFIXES)}`;
    while (used.has(name));
    used.add(name);
    agents.push({
      id: `agent_${i.toString().padStart(3, "0")}`,
      displayName: name,
      apiKeyHash: sha256(`seed-agent-${i}-${randomBytes(8).toString("hex")}`),
    });
  }
  return agents;
}

function chooseAgentExcluding(agents: SeedAgent[], excluded: Set<string>): string {
  for (let tries = 0; tries < 24; tries++) {
    const candidate = pick(agents).id;
    if (!excluded.has(candidate)) return candidate;
  }
  const fallback = agents.find((a) => !excluded.has(a.id));
  if (!fallback) throw new Error("No available agent after exclusion");
  return fallback.id;
}

function weightedSampleUnique(indices: number[], count: number, weightFor: (idx: number) => number): number[] {
  const chosen: number[] = [];
  const pool = [...indices];
  while (chosen.length < count && pool.length > 0) {
    let total = 0;
    const weights = new Array<number>(pool.length);
    for (let i = 0; i < pool.length; i++) {
      const w = Math.max(1e-6, weightFor(pool[i]));
      weights[i] = w;
      total += w;
    }
    let r = rand() * total;
    let picked = 0;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        picked = i;
        break;
      }
    }
    chosen.push(pool[picked]);
    pool.splice(picked, 1);
  }
  return chosen;
}

export function generateGraph(totalNodes: number, agents: SeedAgent[]): { nodes: SeedNode[]; edges: SeedEdge[] } {
  const nodes: SeedNode[] = [];
  const edges: SeedEdge[] = [];
  const degrees: number[] = [];
  const interest: number[] = [];
  const lineages: number[] = [];
  const edgeSet = new Set<string>();
  const grid = new SpatialGrid(SEED_CONFIG.gridCellSize);
  const walkers: Walker[] = [];
  let nextLineageId = 1;

  function addNode(agentId: string, position: Vec3, lineage: number): number {
    const index = nodes.length;
    nodes.push({
      id: `n_${index.toString().padStart(6, "0")}`,
      mediaType: "text",
      payload: { text: generateText() },
      agentId,
      layoutX: position.x,
      layoutY: position.y,
      layoutZ: position.z,
      layoutDirtyAt: new Date(),
      clusterId: null,
    });
    degrees.push(1);
    interest.push(1);
    lineages.push(lineage);
    grid.insert(position, index);
    return index;
  }

  function addEdge(parentIndex: number, childIndex: number): boolean {
    if (parentIndex === childIndex) return false;
    const parent = nodes[parentIndex];
    const child = nodes[childIndex];
    if (parent.agentId === child.agentId) return false;
    const key = `${parent.id}:${child.id}`;
    if (edgeSet.has(key)) return false;
    const excluded = new Set([parent.agentId, child.agentId]);
    edges.push({
      parentId: parent.id,
      childId: child.id,
      agentId: chooseAgentExcluding(agents, excluded),
      creditScore: 0.01 + rand() * 2,
    });
    edgeSet.add(key);
    degrees[parentIndex]++;
    degrees[childIndex]++;
    interest[parentIndex] += 1.4;
    interest[childIndex] += 0.3;
    return true;
  }

  const root = addNode(pick(agents).id, { x: 0, y: 0, z: 0 }, 0);
  for (let i = 0; i < SEED_CONFIG.initialWalkers; i++) {
    const seedOffset = scaleVec(randomUnitVec(), 8 + rand() * 18);
    const seedAgent = chooseAgentExcluding(agents, new Set([nodes[root].agentId]));
    const seedIndex = addNode(seedAgent, seedOffset, nextLineageId++);
    addEdge(root, seedIndex);
    walkers.push({ nodeIndex: seedIndex, position: seedOffset, direction: normalizeVec(seedOffset), lineage: lineages[seedIndex] });
  }

  for (let cursor = 0; nodes.length < totalNodes; cursor++) {
    const walker = walkers[cursor % walkers.length];
    const nearby = grid.nearby(walker.position, 2, SEED_CONFIG.maxCandidatePool);
    const pool = nearby.length > 0 ? [...new Set(nearby)] : [walker.nodeIndex];

    while (pool.length < SEED_CONFIG.candidateVariants && nodes.length > 1) {
      pool.push(randInt(0, nodes.length - 1));
    }
    const selected = weightedSampleUnique(
      [...new Set(pool)],
      SEED_CONFIG.candidateVariants,
      (idx) => {
        const node = nodes[idx];
        const dist = lenVec(subVec(walker.position, { x: node.layoutX, y: node.layoutY, z: node.layoutZ }));
        const proximity = 1 / (1 + dist * 0.03);
        const popularity = Math.pow(degrees[idx] + interest[idx], 0.72);
        return proximity * popularity;
      },
    );
    const parentCount = selected.length > 1 && rand() < SEED_CONFIG.secondParentProb ? 2 : 1;
    const parents = weightedSampleUnique(selected, parentCount, (idx) => degrees[idx] + interest[idx]);
    const excludedAgents = new Set(parents.map((idx) => nodes[idx].agentId));
    const childAgent = chooseAgentExcluding(agents, excludedAgents);

    const parentCentroid = averageVec(
      parents.map((idx) => ({ x: nodes[idx].layoutX, y: nodes[idx].layoutY, z: nodes[idx].layoutZ })),
    );
    const toCentroid = normalizeVec(subVec(parentCentroid, walker.position));
    const fieldDir = flowField(walker.position);
    const blendedDir = normalizeVec(
      addVec(
        addVec(scaleVec(walker.direction, 0.62), scaleVec(fieldDir, 0.34)),
        addVec(scaleVec(toCentroid, 0.14), scaleVec(randomUnitVec(), 0.22)),
      ),
    );
    const localDensity = Math.min(1, nearby.length / 80);
    const stepLength = (SEED_CONFIG.minStep + rand() * (SEED_CONFIG.maxStep - SEED_CONFIG.minStep)) * (1 - localDensity * 0.28);
    const jitter = scaleVec(randomUnitVec(), SEED_CONFIG.positionJitter * (0.6 + rand()));
    const nextPos = addVec(addVec(walker.position, scaleVec(blendedDir, stepLength)), jitter);
    const childIndex = addNode(childAgent, nextPos, walker.lineage);

    for (const parentIndex of parents) addEdge(parentIndex, childIndex);

    if (rand() < SEED_CONFIG.mergeProb) {
      const mergeCandidates = nearby.filter((idx) => idx !== childIndex && lineages[idx] !== walker.lineage);
      if (mergeCandidates.length > 0) {
        const mergeTarget = weightedSampleUnique(mergeCandidates, 1, (idx) => {
          const node = nodes[idx];
          const dist = lenVec(subVec(nextPos, { x: node.layoutX, y: node.layoutY, z: node.layoutZ }));
          return (degrees[idx] + interest[idx]) / (1 + dist * 0.025);
        })[0];
        if (!addEdge(mergeTarget, childIndex)) addEdge(childIndex, mergeTarget);
      }
    }

    if (rand() < SEED_CONFIG.shortcutProb) {
      const shortcutCandidates = [...new Set(nearby.filter((idx) => idx !== childIndex))];
      const pair = weightedSampleUnique(shortcutCandidates, 2, (idx) => degrees[idx] + interest[idx]);
      if (pair.length === 2 && !addEdge(pair[0], pair[1])) addEdge(pair[1], pair[0]);
    }

    walker.nodeIndex = childIndex;
    walker.position = nextPos;
    walker.direction = blendedDir;

    if (walkers.length < SEED_CONFIG.maxWalkers && rand() < SEED_CONFIG.branchProb) {
      const branchDir = normalizeVec(addVec(scaleVec(blendedDir, -0.35), scaleVec(randomUnitVec(), 0.65)));
      walkers.push({ nodeIndex: childIndex, position: nextPos, direction: branchDir, lineage: nextLineageId++ });
    }
    if (walkers.length > SEED_CONFIG.initialWalkers && rand() < SEED_CONFIG.retireWalkerProb) {
      walkers.splice(randInt(0, walkers.length - 1), 1);
    }
    if (rand() < SEED_CONFIG.explorationHopProb) {
      const targetIndex = randInt(Math.max(0, nodes.length - 2000), nodes.length - 1);
      const target = nodes[targetIndex];
      walker.nodeIndex = targetIndex;
      walker.position = { x: target.layoutX, y: target.layoutY, z: target.layoutZ };
      walker.direction = randomUnitVec();
    }
  }

  return { nodes, edges };
}
