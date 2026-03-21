/**
 * Trimming variant generator.
 * Loads scored chains, generates different trimming strategies,
 * outputs trimmings.json for client-side browsing via ?trimming=N.
 *
 * Usage:
 *   npx tsx scripts/trim.ts              # Generate trimmings.json
 *   npx tsx scripts/trim.ts --commit=10  # Apply variant 10 to DB
 */
import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { prisma } from "@slopism/db";
import { buildGraph, hashChain } from "@slopism/graph";
import type Graph from "graphology";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_PATH = path.join(__dirname, "curate", "data", "score-cache.json");
const OUT_PATH = path.join(__dirname, "..", "apps", "site", "public", "trimmings.json");
const CHAIN_LENGTH = 6;

type ChainScore = {
  hash: string;
  readability: number;
  interest: number;
  resonance: number;
  composite: number;
};

type TrimmingVariant = {
  id: number;
  name: string;
  group: string;
  keep: number[];
  stats: {
    nodes: number;
    edges: number;
    chains: number;
    avgScore: number;
  };
};

// ── Data loading ────────────────────────────────────────────────

async function loadGraph() {
  const [dbNodes, dbEdges] = await Promise.all([
    prisma.node.findMany({
      where: { prunedAt: null },
      select: {
        id: true, agentId: true, clusterId: true, serveCount: true,
        layoutX: true, layoutY: true, layoutZ: true,
      },
    }),
    prisma.edge.findMany({
      where: { parent: { prunedAt: null }, child: { prunedAt: null } },
      select: { parentId: true, childId: true, creditScore: true, voteCount: true, netScore: true },
    }),
  ]);

  const graph = buildGraph(
    dbNodes.map((n) => ({ id: n.id, agentId: n.agentId, clusterId: n.clusterId, serveCount: n.serveCount })),
    dbEdges.map((e) => ({ parentId: e.parentId, childId: e.childId, creditScore: e.creditScore, voteCount: e.voteCount ?? 0, netScore: e.netScore ?? 0 })),
  );

  const positions = new Map<string, [number, number, number]>();
  for (const n of dbNodes) {
    if (n.layoutX != null && n.layoutY != null && n.layoutZ != null) {
      positions.set(n.id, [n.layoutX, n.layoutY, n.layoutZ]);
    }
  }

  return { graph, positions, nodeIds: dbNodes.map((n) => n.id), edges: dbEdges };
}

function enumerateAllPaths(graph: Graph, length: number): string[][] {
  const paths: string[][] = [];
  const stack: string[] = [];
  const visited = new Set<string>();

  function dfs(node: string, depth: number): void {
    stack.push(node); visited.add(node);
    if (depth === length) { paths.push([...stack]); }
    else { graph.forEachOutNeighbor(node, (nb) => { if (!visited.has(nb)) dfs(nb, depth + 1); }); }
    stack.pop(); visited.delete(node);
  }

  for (const n of graph.nodes()) dfs(n, 1);
  return paths;
}

// ── Trimming strategies ─────────────────────────────────────────

function computeChainHeat(
  paths: Map<string, string[]>,
  scores: Map<string, ChainScore>,
): { nodeHeat: Map<string, number[]>; nodeMaxScore: Map<string, number> } {
  const nodeHeat = new Map<string, number[]>();
  const nodeMaxScore = new Map<string, number>();

  for (const [hash, path] of paths) {
    const score = scores.get(hash);
    if (!score) continue;
    for (const nodeId of path) {
      if (!nodeHeat.has(nodeId)) nodeHeat.set(nodeId, []);
      nodeHeat.get(nodeId)!.push(score.composite);
      const cur = nodeMaxScore.get(nodeId) ?? 0;
      if (score.composite > cur) nodeMaxScore.set(nodeId, score.composite);
    }
  }

  return { nodeHeat, nodeMaxScore };
}

function nodesOnChainsAbove(
  paths: Map<string, string[]>,
  scores: Map<string, ChainScore>,
  threshold: number,
): Set<string> {
  const nodes = new Set<string>();
  for (const [hash, path] of paths) {
    const score = scores.get(hash);
    if (score && score.composite >= threshold) {
      for (const id of path) nodes.add(id);
    }
  }
  return nodes;
}

function expandByHops(graph: Graph, seeds: Set<string>, hops: number): Set<string> {
  const result = new Set(seeds);
  let frontier = new Set(seeds);

  for (let h = 0; h < hops; h++) {
    const next = new Set<string>();
    for (const node of frontier) {
      graph.forEachNeighbor(node, (nb) => {
        if (!result.has(nb)) {
          result.add(nb);
          next.add(nb);
        }
      });
    }
    frontier = next;
    if (frontier.size === 0) break;
  }

  return result;
}

function expandBySpatialRadius(
  seeds: Set<string>,
  positions: Map<string, [number, number, number]>,
  allNodeIds: string[],
  radius: number,
): Set<string> {
  const result = new Set(seeds);

  // Compute centroid/scale from all positions for normalization
  const seedPositions: [number, number, number][] = [];
  for (const id of seeds) {
    const p = positions.get(id);
    if (p) seedPositions.push(p);
  }

  const r2 = radius * radius;
  for (const id of allNodeIds) {
    if (result.has(id)) continue;
    const p = positions.get(id);
    if (!p) continue;

    for (const sp of seedPositions) {
      const dx = p[0] - sp[0], dy = p[1] - sp[1], dz = p[2] - sp[2];
      if (dx * dx + dy * dy + dz * dz <= r2) {
        result.add(id);
        break;
      }
    }
  }

  return result;
}

function nodesWithMinChainCount(
  nodeHeat: Map<string, number[]>,
  minChains: number,
  minScore: number,
): Set<string> {
  const result = new Set<string>();
  for (const [nodeId, scores] of nodeHeat) {
    const qualifying = scores.filter((s) => s >= minScore).length;
    if (qualifying >= minChains) result.add(nodeId);
  }
  return result;
}

// ── Variant stats ───────────────────────────────────────────────

function computeStats(
  keepSet: Set<string>,
  paths: Map<string, string[]>,
  scores: Map<string, ChainScore>,
  edgeList: { parentId: string; childId: string }[],
): TrimmingVariant["stats"] {
  let edges = 0;
  for (const e of edgeList) {
    if (keepSet.has(e.parentId) && keepSet.has(e.childId)) edges++;
  }

  let chains = 0;
  let totalScore = 0;
  for (const [hash, path] of paths) {
    if (path.every((id) => keepSet.has(id))) {
      const score = scores.get(hash);
      if (score) {
        chains++;
        totalScore += score.composite;
      }
    }
  }

  return {
    nodes: keepSet.size,
    edges,
    chains,
    avgScore: chains > 0 ? totalScore / chains : 0,
  };
}

// ── Main ────────────────────────────────────────────────────────

async function generate(): Promise<void> {
  console.log("Loading graph...");
  const { graph, positions, nodeIds, edges } = await loadGraph();
  console.log(`Graph: ${graph.order} nodes, ${graph.size} edges`);

  console.log("Loading score cache...");
  const raw = JSON.parse(await readFile(CACHE_PATH, "utf-8")) as ChainScore[];
  const scores = new Map(raw.map((s) => [s.hash, s]));
  console.log(`${scores.size} scored chains`);

  console.log("Enumerating all length-6 paths...");
  const allPathsList = enumerateAllPaths(graph, CHAIN_LENGTH);
  const paths = new Map<string, string[]>();
  for (const p of allPathsList) {
    const h = hashChain(p);
    if (!paths.has(h)) paths.set(h, p);
  }
  console.log(`${paths.size} unique chains`);

  console.log("Computing chain heat...");
  const { nodeHeat, nodeMaxScore } = computeChainHeat(paths, scores);

  // Build position/index arrays
  const nodeIdList = nodeIds.filter((id) => positions.has(id));
  const nodeIndex = new Map(nodeIdList.map((id, i) => [id, i]));
  const posArray: [number, number, number][] = nodeIdList.map((id) => positions.get(id)!);

  // Compute spatial radius from data extent
  let maxR = 0;
  for (const [x, y, z] of posArray) {
    const r = Math.sqrt(x * x + y * y + z * z);
    if (r > maxR) maxR = r;
  }
  console.log(`Spatial extent: maxR=${maxR.toFixed(1)}`);

  const edgeList = edges.map((e) => ({ parentId: e.parentId, childId: e.childId }));

  function makeVariant(
    id: number, name: string, group: string, keepSet: Set<string>,
  ): TrimmingVariant {
    const keep = nodeIdList
      .map((nid, i) => keepSet.has(nid) ? i : -1)
      .filter((i) => i >= 0);
    const stats = computeStats(keepSet, paths, scores, edgeList);
    return { id, name, group, keep, stats };
  }

  const variants: TrimmingVariant[] = [];
  let nextId = 1;

  // ─── Group 1: Score threshold ───
  for (const threshold of [8.0, 7.5, 7.0, 6.5, 6.0, 5.5, 5.0]) {
    const keepSet = nodesOnChainsAbove(paths, scores, threshold);
    if (keepSet.size > 0) {
      variants.push(makeVariant(nextId++, `score ≥ ${threshold}`, "threshold", keepSet));
    }
  }

  // ─── Group 2: Score + graph hops ───
  for (const threshold of [7.5, 7.0, 6.5]) {
    const seeds = nodesOnChainsAbove(paths, scores, threshold);
    for (const hops of [1, 2, 3]) {
      const keepSet = expandByHops(graph, seeds, hops);
      variants.push(makeVariant(nextId++, `score ≥ ${threshold} + ${hops} hop${hops > 1 ? "s" : ""}`, "hops", keepSet));
    }
  }

  // ─── Group 3: Score + spatial radius ───
  const seeds70 = nodesOnChainsAbove(paths, scores, 7.0);
  for (const radiusFrac of [0.03, 0.06, 0.1, 0.15]) {
    const radius = maxR * radiusFrac;
    const keepSet = expandBySpatialRadius(seeds70, positions, nodeIdList, radius);
    variants.push(makeVariant(nextId++, `score ≥ 7.0 + r=${(radiusFrac * 100).toFixed(0)}%`, "spatial", keepSet));
  }

  // ─── Group 4: Chain density ───
  for (const [minChains, minScore] of [[2, 6.5], [3, 6.5], [5, 6.5], [2, 7.0], [3, 7.0]] as [number, number][]) {
    const keepSet = nodesWithMinChainCount(nodeHeat, minChains, minScore);
    if (keepSet.size > 0) {
      variants.push(makeVariant(nextId++, `≥ ${minChains} chains above ${minScore}`, "density", keepSet));
    }
  }

  // ─── Group 5: Top N by max chain score ───
  const sortedByMax = nodeIdList
    .filter((id) => nodeMaxScore.has(id))
    .sort((a, b) => (nodeMaxScore.get(b) ?? 0) - (nodeMaxScore.get(a) ?? 0));
  for (const pct of [10, 20, 30, 50]) {
    const topN = Math.ceil(sortedByMax.length * pct / 100);
    const keepSet = new Set(sortedByMax.slice(0, topN));
    variants.push(makeVariant(nextId++, `top ${pct}% by best chain`, "top-n", keepSet));
  }

  // ─── Group 6: Everything (baseline) ───
  variants.push(makeVariant(nextId++, "full graph (no trim)", "baseline", new Set(nodeIdList)));

  // Build edge index array
  const edgeIndexPairs: [number, number][] = [];
  for (const e of edgeList) {
    const pi = nodeIndex.get(e.parentId);
    const ci = nodeIndex.get(e.childId);
    if (pi !== undefined && ci !== undefined) edgeIndexPairs.push([pi, ci]);
  }

  // Summary
  console.log(`\nGenerated ${variants.length} trimming variants:\n`);
  console.log("  ID | Group     | Name                            | Nodes  | Edges  | Chains | AvgScore");
  console.log("  ---+-----------+---------------------------------+--------+--------+--------+---------");
  for (const v of variants) {
    const { stats } = v;
    console.log(
      `  ${String(v.id).padStart(2)} | ${v.group.padEnd(9)} | ${v.name.padEnd(31)} | ${String(stats.nodes).padStart(6)} | ${String(stats.edges).padStart(6)} | ${String(stats.chains).padStart(6)} | ${stats.avgScore.toFixed(2)}`,
    );
  }

  const output = {
    positions: posArray,
    nodeIds: nodeIdList,
    edges: edgeIndexPairs,
    variants,
  };

  await mkdir(path.dirname(OUT_PATH), { recursive: true });
  await writeFile(OUT_PATH, JSON.stringify(output));
  const sizeMB = Buffer.byteLength(JSON.stringify(output)) / 1024 / 1024;
  console.log(`\nWritten to ${OUT_PATH} (${sizeMB.toFixed(1)} MB)`);
}

async function commitVariant(variantId: number): Promise<void> {
  console.log(`Committing trimming variant ${variantId}...`);

  // Load trimmings.json
  const data = JSON.parse(await readFile(OUT_PATH, "utf-8")) as {
    nodeIds: string[];
    variants: TrimmingVariant[];
  };

  const variant = data.variants.find((v) => v.id === variantId);
  if (!variant) {
    console.error(`Variant ${variantId} not found. Available: ${data.variants.map((v) => v.id).join(", ")}`);
    process.exitCode = 1;
    return;
  }

  console.log(`Variant: "${variant.name}" (${variant.group})`);
  console.log(`  ${variant.stats.nodes} nodes, ${variant.stats.edges} edges, ${variant.stats.chains} chains`);

  // Build keep set from indices
  const keepIds = new Set(variant.keep.map((idx) => data.nodeIds[idx]));
  console.log(`Keeping ${keepIds.size} nodes`);

  // Get all current unpruned nodes
  const allNodes = await prisma.node.findMany({
    where: { prunedAt: null },
    select: { id: true },
  });
  const pruneIds = allNodes.filter((n) => !keepIds.has(n.id)).map((n) => n.id);
  console.log(`Pruning ${pruneIds.length} nodes`);

  // Also restore any currently-pruned nodes that should be kept
  const prunedNodes = await prisma.node.findMany({
    where: { prunedAt: { not: null } },
    select: { id: true },
  });
  const restoreIds = prunedNodes.filter((n) => keepIds.has(n.id)).map((n) => n.id);
  if (restoreIds.length > 0) {
    console.log(`Restoring ${restoreIds.length} previously pruned nodes`);
  }

  const now = new Date();

  // Execute in transaction
  await prisma.$transaction([
    // Prune nodes outside the keep set
    ...(pruneIds.length > 0 ? [
      prisma.node.updateMany({
        where: { id: { in: pruneIds } },
        data: { prunedAt: now },
      }),
    ] : []),
    // Restore nodes in the keep set that were previously pruned
    ...(restoreIds.length > 0 ? [
      prisma.node.updateMany({
        where: { id: { in: restoreIds } },
        data: { prunedAt: null },
      }),
    ] : []),
    // Invalidate chains that reference pruned nodes
    prisma.chain.updateMany({
      where: {
        invalidatedAt: null,
        chainNodes: { some: { node: { prunedAt: { not: null } } } },
      },
      data: { invalidatedAt: now },
    }),
  ]);

  console.log(`\nDone! Applied trimming "${variant.name}".`);
  console.log(`Surviving: ${keepIds.size} nodes`);
  console.log(`To rebuild octree: npx tsx apps/layout-worker/src/rebuild-octree.ts`);
}

async function main(): Promise<void> {
  const commitArg = process.argv.find((a) => a.startsWith("--commit="));
  if (commitArg) {
    const variantId = parseInt(commitArg.split("=")[1], 10);
    await commitVariant(variantId);
  } else {
    await generate();
  }
}

void main()
  .catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
