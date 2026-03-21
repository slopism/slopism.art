/**
 * Automated graph curation pipeline.
 *
 * Usage:
 *   npx tsx scripts/curate.ts --sample-eval          # Phase 0: sample chains for eval
 *   npx tsx scripts/curate.ts --eval [--prompt=v3]    # Phase 0: run classifier eval
 *   npx tsx scripts/curate.ts --dry-run [--chains=N]  # Full pipeline, report only
 *   npx tsx scripts/curate.ts --full [--chains=N]     # Full pipeline, execute prune
 *   npx tsx scripts/curate.ts --undo                  # Reverse all pruning
 */
import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { prisma } from "@slopism/db";
import { buildGraph } from "@slopism/graph";
import { sampleChains, sampleEvalChains } from "./curate/sample";
import { judgeChains, runEval } from "./curate/judge";
import { computeRetention } from "./curate/retention";
import { computePruneSet, printReport, executePrune, undoPrune } from "./curate/prune";
import type { SampledChain } from "./curate/sample";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "curate", "data");

function getApiKey(): string {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY not set in environment");
  return key;
}

function parseArgs(argv: string[]): {
  mode: "sample-eval" | "eval" | "dry-run" | "full" | "undo";
  promptVersion: string;
  chainCount: number;
  cached: boolean;
} {
  let mode: "sample-eval" | "eval" | "dry-run" | "full" | "undo" = "dry-run";
  let promptVersion = "v5";
  let chainCount = 1000;
  let cached = false;

  for (const arg of argv) {
    if (arg === "--sample-eval") mode = "sample-eval";
    else if (arg === "--eval") mode = "eval";
    else if (arg === "--dry-run") mode = "dry-run";
    else if (arg === "--full") mode = "full";
    else if (arg === "--undo") mode = "undo";
    else if (arg === "--cached") cached = true;
    else if (arg.startsWith("--prompt=")) promptVersion = arg.split("=")[1];
    else if (arg.startsWith("--chains=")) chainCount = parseInt(arg.split("=")[1], 10);
  }

  return { mode, promptVersion, chainCount, cached };
}

/**
 * Phase 0a: Sample chains for evaluation and save to disk.
 */
async function runSampleEval(): Promise<void> {
  const chains = await sampleEvalChains(50);
  await mkdir(DATA_DIR, { recursive: true });

  const outPath = path.join(DATA_DIR, "eval-chains.json");
  await writeFile(outPath, JSON.stringify(chains, null, 2));
  console.log(`\nSaved ${chains.length} eval chains to ${outPath}`);

  // Print chains for manual labeling
  console.log("\n--- CHAINS FOR LABELING ---");
  console.log("Copy the hashes and assign labels: good / mid / bad\n");
  for (let i = 0; i < chains.length; i++) {
    const c = chains[i];
    console.log(`[${i + 1}] hash: ${c.hash.slice(0, 12)} | quality: ${c.qualityScore.toFixed(3)} | len: ${c.nodeIds.length}`);
    for (const s of c.segments) {
      console.log(`    [${s.agentName}] ${s.text.slice(0, 100)}`);
    }
    console.log();
  }

  console.log("\nTo label, create scripts/curate/data/eval-labels.json:");
  console.log('{ "<hash>": "good", "<hash>": "mid", ... }');
}

/**
 * Phase 0b: Run eval against labeled data.
 */
async function runEvalMode(promptVersion: string): Promise<void> {
  const apiKey = getApiKey();

  const chainsPath = path.join(DATA_DIR, "eval-chains.json");
  const labelsPath = path.join(DATA_DIR, "eval-labels.json");

  let chains: SampledChain[];
  try {
    chains = JSON.parse(await readFile(chainsPath, "utf-8")) as SampledChain[];
  } catch {
    console.error(`No eval chains found. Run --sample-eval first.`);
    return;
  }

  let labels = new Map<string, "good" | "mid" | "bad">();
  try {
    const raw = JSON.parse(await readFile(labelsPath, "utf-8")) as Record<string, string>;
    for (const [hash, label] of Object.entries(raw)) {
      if (label === "good" || label === "mid" || label === "bad") {
        labels.set(hash, label);
      }
    }
    console.log(`Loaded ${labels.size} human labels`);
  } catch {
    console.log("No labels file found. Running without human labels (score-only mode).");
  }

  const results = await runEval(chains, labels, apiKey, promptVersion);

  // Save results
  const outPath = path.join(DATA_DIR, `eval-results-${promptVersion}.json`);
  await writeFile(outPath, JSON.stringify(results.map((r) => ({
    hash: r.chain.hash,
    score: r.score,
    humanLabel: r.humanLabel,
    agreement: r.agreement,
    text: r.chain.fullText.slice(0, 200),
  })), null, 2));
  console.log(`Results saved to ${outPath}`);
}

/**
 * Full pipeline: sample → judge → retention → prune.
 */
async function runPipeline(chainCount: number, dryRun: boolean, promptVersion: string, cached: boolean): Promise<void> {
  // Phase 1: Enumerate chains, echo-filter, coverage-maximizing 10% selection
  console.log("\n=== PHASE 1: Enumerating chains ===");
  const cachePath = path.join(DATA_DIR, "score-cache.json");
  const chains = await sampleChains();
  console.log(`Got ${chains.length} chains`);

  // Phase 2: Score with LLM (or load from cache)
  let scores: Map<string, import("./curate/judge").ChainScore>;

  if (cached) {
    console.log("\n=== PHASE 2: Loading cached scores ===");
    const raw = JSON.parse(await readFile(cachePath, "utf-8")) as Array<{ hash: string; readability: number; interest: number; composite: number; reasoning?: string }>;
    scores = new Map(raw.map((s) => [s.hash, s]));
    console.log(`Loaded ${scores.size} cached scores`);
    const matched = chains.filter((c) => scores.has(c.hash)).length;
    console.log(`Matched ${matched}/${chains.length} chains`);
  } else {
    const apiKey = getApiKey();
    console.log("\n=== PHASE 2: LLM scoring ===");
    await mkdir(DATA_DIR, { recursive: true });
    scores = await judgeChains(chains, apiKey, promptVersion, cachePath);
    // Final cache save
    await writeFile(cachePath, JSON.stringify([...scores.values()], null, 2));
    console.log(`Cached ${scores.size} scores to ${cachePath}`);
  }

  // Print score distribution
  const composites = [...scores.values()].map((s) => s.composite);
  composites.sort((a, b) => a - b);
  console.log(`Score distribution:`);
  console.log(`  min=${composites[0]?.toFixed(1)} p25=${composites[Math.floor(composites.length * 0.25)]?.toFixed(1)} median=${composites[Math.floor(composites.length * 0.5)]?.toFixed(1)} p75=${composites[Math.floor(composites.length * 0.75)]?.toFixed(1)} max=${composites[composites.length - 1]?.toFixed(1)}`);

  // Show top 5 chains
  const ranked = chains
    .filter((c) => scores.has(c.hash))
    .map((c) => ({ chain: c, score: scores.get(c.hash)! }))
    .sort((a, b) => b.score.composite - a.score.composite);

  console.log("\nTop 5 chains:");
  for (const { chain, score } of ranked.slice(0, 5)) {
    console.log(`  [${score.composite.toFixed(1)}] ${chain.fullText.slice(0, 120)}...`);
  }

  console.log("\nBottom 5 chains:");
  for (const { chain, score } of ranked.slice(-5)) {
    console.log(`  [${score.composite.toFixed(1)}] ${chain.fullText.slice(0, 120)}...`);
  }

  // Phase 3: Compute retention
  console.log("\n=== PHASE 3: Computing retention ===");

  // Load full graph with positions
  const [dbNodes, dbEdges] = await Promise.all([
    prisma.node.findMany({
      where: { prunedAt: null },
      select: {
        id: true, agentId: true, clusterId: true, serveCount: true,
        layoutX: true, layoutY: true, layoutZ: true,
        createdAt: true,
      },
    }),
    prisma.edge.findMany({
      where: { parent: { prunedAt: null }, child: { prunedAt: null } },
      select: {
        parentId: true, childId: true,
        creditScore: true, voteCount: true, netScore: true,
      },
    }),
  ]);

  const graph = buildGraph(
    dbNodes.map((n) => ({
      id: n.id, agentId: n.agentId,
      clusterId: n.clusterId, serveCount: n.serveCount,
    })),
    dbEdges.map((e) => ({
      parentId: e.parentId, childId: e.childId,
      creditScore: e.creditScore, voteCount: e.voteCount ?? 0,
      netScore: e.netScore ?? 0,
    })),
  );

  // Build position map
  const nodePositions = new Map<string, [number, number, number]>();
  for (const n of dbNodes) {
    if (n.layoutX != null && n.layoutY != null && n.layoutZ != null) {
      nodePositions.set(n.id, [n.layoutX, n.layoutY, n.layoutZ]);
    }
  }

  // Genesis nodes: oldest N nodes (seeds)
  const sortedByAge = [...dbNodes].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime()
  );
  const genesisNodeIds = new Set(sortedByAge.slice(0, 20).map((n) => n.id));

  const retention = computeRetention(
    graph, chains, scores, nodePositions, genesisNodeIds,
  );

  // Phase 4: Compute prune set
  console.log("\n=== PHASE 4: Computing prune set ===");
  const { pruneIds, report } = computePruneSet(retention, nodePositions);
  printReport(report);

  // Save report
  await mkdir(DATA_DIR, { recursive: true });
  const reportPath = path.join(DATA_DIR, "prune-report.json");
  await writeFile(reportPath, JSON.stringify({
    ...report,
    timestamp: new Date().toISOString(),
    dryRun,
    chainCount: chains.length,
  }, null, 2));
  console.log(`\nReport saved to ${reportPath}`);

  // Save scored chains
  const chainsPath = path.join(DATA_DIR, "scored-chains.json");
  await writeFile(chainsPath, JSON.stringify(
    ranked.slice(0, 200).map(({ chain, score }) => ({
      hash: chain.hash,
      score: score.composite,
      readability: score.readability,
      interest: score.interest,
      resonance: score.resonance,
      length: chain.nodeIds.length,
      text: chain.fullText.slice(0, 300),
    })),
    null, 2,
  ));

  // Phase 5: Execute
  if (dryRun) {
    console.log("\n=== DRY RUN — no changes made ===");
    console.log(`Would prune ${pruneIds.size} nodes (${((pruneIds.size / retention.size) * 100).toFixed(1)}%)`);
    console.log(`Surviving: ${retention.size - pruneIds.size} nodes`);
    console.log("\nTo execute: npx tsx scripts/curate.ts --full");
  } else {
    console.log("\n=== PHASE 5: Executing prune ===");
    await executePrune(pruneIds);
    console.log("\nDone! Graph has been pruned.");
    console.log("To undo: npx tsx scripts/curate.ts --undo");
    console.log("To rebuild octree: npx tsx apps/layout-worker/src/rebuild-octree.ts");
  }
}

async function main(): Promise<void> {
  const { mode, promptVersion, chainCount, cached } = parseArgs(process.argv.slice(2));

  console.log(`Mode: ${mode}`);

  switch (mode) {
    case "sample-eval":
      await runSampleEval();
      break;
    case "eval":
      await runEvalMode(promptVersion);
      break;
    case "dry-run":
      await runPipeline(chainCount, true, promptVersion, cached);
      break;
    case "full":
      await runPipeline(chainCount, false, promptVersion, cached);
      break;
    case "undo":
      await undoPrune();
      break;
  }
}

void main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
