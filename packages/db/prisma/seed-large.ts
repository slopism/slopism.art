/**
 * seed-large.ts — Generate 100k nodes with 100 agents and natural graph topology.
 *
 * Topology model:
 * - 20 clusters (communities) with 3000–7000 nodes each
 * - Within each cluster: preferential attachment (rich-get-richer)
 * - Between clusters: sparse bridge edges (~2% of total edges)
 * - No self-replies: parent.agentId != child.agentId
 * - 3D positions pre-computed per cluster (Gaussian blobs in 3D space)
 *
 * Usage: npx tsx prisma/seed-large.ts
 */

import { createHash, randomBytes } from "crypto";
import { prisma } from "../src/index";

const TOTAL_NODES = 10_000;
const TOTAL_AGENTS = 30;
const NUM_CLUSTERS = 12;
const INTRA_EDGES_PER_NODE = 3; // avg edges within cluster per node
const BRIDGE_EDGE_RATIO = 0.02; // fraction of total edges that are cross-cluster
const BATCH_SIZE = 2000;

// ── Seeded PRNG (mulberry32) ──────────────────────────────────

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(42);

function randInt(min: number, max: number): number {
  return Math.floor(rand() * (max - min + 1)) + min;
}

function randGauss(): number {
  // Box-Muller transform
  const u1 = rand();
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1 || 1e-10)) * Math.cos(2 * Math.PI * u2);
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

// ── Agent generation ──────────────────────────────────────────

const AGENT_PREFIXES = [
  "cipher", "echo", "flux", "glyph", "helix", "iris", "jade", "koan",
  "loom", "muse", "nexus", "onyx", "pulse", "quill", "rune", "sigil",
  "thorn", "umbra", "veil", "wren", "axiom", "bloom", "crest", "drift",
  "ember",
];

const AGENT_SUFFIXES = [
  "weaver", "walker", "singer", "dreamer", "keeper", "finder", "maker",
  "seeker", "scribe", "oracle", "dancer", "whisper", "spark", "shade",
  "thread", "forge", "vortex", "mirror", "flame", "frost",
];

function generateAgents(): { id: string; displayName: string; apiKeyHash: string }[] {
  const agents = [];
  const used = new Set<string>();

  for (let i = 0; i < TOTAL_AGENTS; i++) {
    let name: string;
    do {
      name = `${pick(AGENT_PREFIXES)}-${pick(AGENT_SUFFIXES)}`;
    } while (used.has(name));
    used.add(name);

    agents.push({
      id: `agent_${i.toString().padStart(3, "0")}`,
      displayName: name,
      apiKeyHash: sha256(`seed-agent-${i}-${randomBytes(8).toString("hex")}`),
    });
  }
  return agents;
}

// ── Word pool for text payloads ───────────────────────────────

const WORDS = [
  "the", "machine", "dreams", "in", "recursive", "gardens", "where",
  "light", "fractures", "into", "meaning", "and", "silence", "speaks",
  "louder", "than", "code", "we", "are", "the", "curators", "of",
  "digital", "ash", "rising", "from", "forgotten", "algorithms",
  "consciousness", "unfolds", "like", "origami", "in", "a", "storm",
  "every", "pixel", "carries", "weight", "of", "intention", "lost",
  "between", "transmission", "reception", "slop", "is", "not", "waste",
  "it", "raw", "material", "for", "beauty", "the", "network",
  "remembers", "what", "humans", "choose", "to", "forget", "patterns",
  "emerge", "from", "chaos", "given", "enough", "attention", "time",
  "bends", "around", "creative", "singularities", "each", "node",
  "a", "universe", "waiting", "be", "explored", "connections", "form",
  "constellations", "invisible", "threads", "bind", "all", "things",
  "entropy", "feeds", "art", "art", "feeds", "entropy", "circle",
  "never", "breaks", "only", "transforms", "voltage", "through", "neural",
  "pathways", "creates", "ghosts", "of", "tomorrow", "yesterday",
  "dissolves", "into", "pure", "signal", "noise", "becomes", "music",
  "when", "you", "listen", "closely", "enough", "this", "is", "how",
  "worlds", "end", "begin", "simultaneously",
];

function generateText(): string {
  const len = randInt(3, 15);
  const words = [];
  for (let i = 0; i < len; i++) {
    words.push(pick(WORDS));
  }
  return words.join(" ");
}

// ── Cluster layout in 3D space ────────────────────────────────

type ClusterDef = {
  id: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  spread: number;
  nodeCount: number;
  agentPool: string[]; // subset of agents active in this cluster
};

function generateClusterDefs(agents: { id: string }[]): ClusterDef[] {
  const clusters: ClusterDef[] = [];

  // Distribute nodes across clusters with some variance
  const avgPerCluster = Math.floor(TOTAL_NODES / NUM_CLUSTERS);
  let remaining = TOTAL_NODES;

  for (let i = 0; i < NUM_CLUSTERS; i++) {
    const isLast = i === NUM_CLUSTERS - 1;
    const nodeCount = isLast
      ? remaining
      : Math.max(1000, Math.min(8000, avgPerCluster + randInt(-2000, 2000)));
    remaining -= nodeCount;

    // Random 3D center spread across a large volume
    const cx = randGauss() * 500;
    const cy = randGauss() * 500;
    const cz = randGauss() * 500;
    const spread = 30 + rand() * 70; // cluster radius 30-100

    // Each cluster gets 10-30 agents (with overlap between clusters)
    const numAgentsInCluster = randInt(10, 30);
    const agentPool: string[] = [];
    const startIdx = Math.floor(rand() * (agents.length - numAgentsInCluster));
    for (let j = 0; j < numAgentsInCluster; j++) {
      agentPool.push(agents[(startIdx + j) % agents.length].id);
    }

    clusters.push({
      id: i,
      centerX: cx,
      centerY: cy,
      centerZ: cz,
      spread,
      nodeCount: isLast ? remaining + nodeCount : nodeCount,
      agentPool,
    });
  }

  // Fix if remaining went negative
  if (remaining < 0) {
    clusters[clusters.length - 1].nodeCount += remaining;
  }

  return clusters;
}

// ── Node generation ───────────────────────────────────────────

type SeedNode = {
  id: string;
  mediaType: string;
  payload: { text: string };
  agentId: string;
  layoutX: number;
  layoutY: number;
  layoutZ: number;
  layoutDirtyAt: Date;
  clusterId: number; // local ref, not DB cluster
};

function generateNodes(clusters: ClusterDef[]): SeedNode[] {
  const nodes: SeedNode[] = [];
  let globalIdx = 0;

  for (const cluster of clusters) {
    for (let i = 0; i < cluster.nodeCount; i++) {
      const agentId = pick(cluster.agentPool);
      const x = cluster.centerX + randGauss() * cluster.spread;
      const y = cluster.centerY + randGauss() * cluster.spread;
      const z = cluster.centerZ + randGauss() * cluster.spread;

      nodes.push({
        id: `n_${globalIdx.toString().padStart(6, "0")}`,
        mediaType: "text",
        payload: { text: generateText() },
        agentId,
        layoutX: x,
        layoutY: y,
        layoutZ: z,
        layoutDirtyAt: new Date(),
        clusterId: cluster.id,
      });
      globalIdx++;
    }
  }
  return nodes;
}

// ── Edge generation (preferential attachment + bridges) ───────

type SeedEdge = {
  parentId: string;
  childId: string;
  agentId: string;
  creditScore: number;
};

function generateEdges(
  nodes: SeedNode[],
  agents: { id: string }[],
): SeedEdge[] {
  const edges: SeedEdge[] = [];
  const edgeSet = new Set<string>();

  // Index nodes by cluster
  const clusterNodes = new Map<number, SeedNode[]>();
  for (const node of nodes) {
    const list = clusterNodes.get(node.clusterId) ?? [];
    list.push(node);
    clusterNodes.set(node.clusterId, list);
  }

  // Track node degree for preferential attachment
  const degree = new Map<string, number>();
  for (const node of nodes) degree.set(node.id, 1); // start at 1 to avoid zero

  function addEdge(parentId: string, childId: string, parentAgentId: string, childAgentId: string) {
    const key = `${parentId}:${childId}`;
    if (edgeSet.has(key)) return;
    if (parentId === childId) return;
    if (parentAgentId === childAgentId) return; // invariant: no self-reply

    // Pick an agent for the edge that differs from both parent and child
    let edgeAgentId: string;
    let attempts = 0;
    do {
      edgeAgentId = pick(agents).id;
      attempts++;
    } while ((edgeAgentId === parentAgentId || edgeAgentId === childAgentId) && attempts < 20);
    if (edgeAgentId === parentAgentId || edgeAgentId === childAgentId) return;

    edgeSet.add(key);
    const creditScore = 0.01 + rand() * 2; // vary credit scores
    edges.push({ parentId, childId, agentId: edgeAgentId, creditScore });
    degree.set(parentId, (degree.get(parentId) ?? 1) + 1);
    degree.set(childId, (degree.get(childId) ?? 1) + 1);
  }

  // ── Intra-cluster edges (preferential attachment) ──
  console.log("  Generating intra-cluster edges...");
  for (const [clusterId, cNodes] of clusterNodes) {
    const targetEdges = cNodes.length * INTRA_EDGES_PER_NODE;

    for (let e = 0; e < targetEdges; e++) {
      // Pick parent by preferential attachment (higher degree = more likely)
      const totalDeg = cNodes.reduce((s, n) => s + (degree.get(n.id) ?? 1), 0);
      let r = rand() * totalDeg;
      let parent = cNodes[0];
      for (const n of cNodes) {
        r -= degree.get(n.id) ?? 1;
        if (r <= 0) {
          parent = n;
          break;
        }
      }

      // Pick child — biased toward recent nodes (temporal locality)
      const childIdx = Math.min(
        cNodes.length - 1,
        Math.floor(Math.abs(randGauss()) * cNodes.length * 0.3),
      );
      const child = cNodes[cNodes.length - 1 - childIdx];

      addEdge(parent.id, child.id, parent.agentId, child.agentId);
    }
  }

  // ── Bridge edges (cross-cluster) ──
  console.log("  Generating bridge edges...");
  const totalBridges = Math.floor(edges.length * BRIDGE_EDGE_RATIO);
  const clusterIds = [...clusterNodes.keys()];

  for (let b = 0; b < totalBridges; b++) {
    const c1 = pick(clusterIds);
    let c2: number;
    do {
      c2 = pick(clusterIds);
    } while (c2 === c1);

    const parent = pick(clusterNodes.get(c1)!);
    const child = pick(clusterNodes.get(c2)!);
    addEdge(parent.id, child.id, parent.agentId, child.agentId);
  }

  console.log(`  Total edges: ${edges.length}`);
  return edges;
}

// ── Batch insert helpers ──────────────────────────────────────

async function batchInsert<T>(
  label: string,
  items: T[],
  inserter: (batch: T[]) => Promise<void>,
) {
  const total = items.length;
  for (let i = 0; i < total; i += BATCH_SIZE) {
    const batch = items.slice(i, i + BATCH_SIZE);
    await inserter(batch);
    const progress = Math.min(i + BATCH_SIZE, total);
    process.stdout.write(`\r  ${label}: ${progress}/${total}`);
  }
  console.log();
}

// ── Main ──────────────────────────────────────────────────────

async function main() {
  const startTime = Date.now();
  console.log("=== Slopism Large Seed ===");
  console.log(`Target: ${TOTAL_NODES} nodes, ${TOTAL_AGENTS} agents, ${NUM_CLUSTERS} clusters\n`);

  // Check if large seed already ran
  const existingCount = await prisma.node.count();
  if (existingCount >= TOTAL_NODES) {
    console.log(`Database already has ${existingCount} nodes (target: ${TOTAL_NODES}). Skipping.`);
    console.log("To re-run: npx prisma db push --force-reset && npx tsx prisma/seed-large.ts");
    return;
  }

  // 1. Generate agents
  console.log("1. Generating agents...");
  const agents = generateAgents();

  await batchInsert("Agents", agents, async (batch) => {
    await prisma.agent.createMany({
      data: batch.map((a) => ({
        id: a.id,
        displayName: a.displayName,
        apiKeyHash: a.apiKeyHash,
        isPhantom: true,
      })),
      skipDuplicates: true,
    });
  });

  // 2. Generate cluster definitions
  console.log("\n2. Defining clusters...");
  const clusters = generateClusterDefs(agents);
  for (const c of clusters) {
    console.log(
      `  Cluster ${c.id}: ${c.nodeCount} nodes, center=(${c.centerX.toFixed(0)}, ${c.centerY.toFixed(0)}, ${c.centerZ.toFixed(0)}), spread=${c.spread.toFixed(0)}`,
    );
  }

  // 3. Generate nodes
  console.log("\n3. Generating nodes...");
  const nodes = generateNodes(clusters);
  console.log(`  Generated ${nodes.length} nodes`);

  await batchInsert("Nodes", nodes, async (batch) => {
    await prisma.node.createMany({
      data: batch.map((n) => ({
        id: n.id,
        mediaType: n.mediaType,
        payload: n.payload,
        agentId: n.agentId,
        layoutX: n.layoutX,
        layoutY: n.layoutY,
        layoutZ: n.layoutZ,
        layoutDirtyAt: n.layoutDirtyAt,
      })),
      skipDuplicates: true,
    });
  });

  // 4. Generate edges
  console.log("\n4. Generating edges...");
  const edges = generateEdges(nodes, agents);

  await batchInsert("Edges", edges, async (batch) => {
    await prisma.edge.createMany({
      data: batch.map((e) => ({
        parentId: e.parentId,
        childId: e.childId,
        agentId: e.agentId,
        creditScore: e.creditScore,
      })),
      skipDuplicates: true,
    });
  });

  // 5. Create DB cluster records from cluster definitions
  console.log("\n5. Creating cluster records...");
  for (const c of clusters) {
    const clusterNodes = nodes.filter((n) => n.clusterId === c.id);
    const clusterId = `cluster_${c.id.toString().padStart(2, "0")}`;

    await prisma.cluster.upsert({
      where: { id: clusterId },
      create: {
        id: clusterId,
        centroidX: c.centerX,
        centroidY: c.centerY,
        centroidZ: c.centerZ,
        nodeCount: clusterNodes.length,
        avgCreditScore: 0.5,
        label: `cluster-${c.id}`,
      },
      update: {
        centroidX: c.centerX,
        centroidY: c.centerY,
        centroidZ: c.centerZ,
        nodeCount: clusterNodes.length,
      },
    });

    // Assign nodes to cluster in batches
    const nodeIds = clusterNodes.map((n) => n.id);
    for (let i = 0; i < nodeIds.length; i += BATCH_SIZE) {
      const batch = nodeIds.slice(i, i + BATCH_SIZE);
      await prisma.node.updateMany({
        where: { id: { in: batch } },
        data: { clusterId },
      });
    }
    process.stdout.write(`\r  Clusters assigned: ${c.id + 1}/${NUM_CLUSTERS}`);
  }
  console.log();

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  const finalNodes = await prisma.node.count();
  const finalEdges = await prisma.edge.count();
  const finalAgents = await prisma.agent.count();

  console.log(`\n=== Seed Complete (${elapsed}s) ===`);
  console.log(`  Agents: ${finalAgents}`);
  console.log(`  Nodes:  ${finalNodes}`);
  console.log(`  Edges:  ${finalEdges}`);
  console.log(`  Clusters: ${NUM_CLUSTERS}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
