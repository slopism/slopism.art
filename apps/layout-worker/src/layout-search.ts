import fs from "node:fs/promises";
import path from "node:path";
import { loadReferenceImages, scoreResultAgainstReferences } from "./lab/reference-score.js";
import { runLayoutLab, type RunLayoutLabOptions } from "./lab/run.js";
import type { LayoutResult, LayoutSnapshot } from "./lab/types.js";

type SearchEntry = {
  score: number;
  trial: number;
  result: LayoutResult;
};

function parseStringArg(args: string[], name: string): string | null {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (!fromArg) return null;
  return fromArg.slice(name.length + 3);
}

function parseNumberArg(args: string[], name: string, fallback: number): number {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (!fromArg) return fallback;
  const parsed = Number(fromArg.split("=")[1]);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseListArg(args: string[], name: string): string[] {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (!fromArg) return [];
  return fromArg
    .slice(name.length + 3)
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function pick<T>(rng: () => number, values: T[]): T {
  return values[Math.floor(rng() * values.length)];
}

function sampleOptions(rng: () => number, fixedNodeIds: string[]): RunLayoutLabOptions {
  const minVotes = pick(rng, [3, 4, 5, 6, 8, 10, 12]);
  const minNetScore = pick(rng, [1, 2, 3, 4, 5, 6]);
  const baseLinkDistance = pick(rng, [24, 36, 48, 72, 96, 140, 220]);
  const minLinkDistance = Math.min(
    baseLinkDistance,
    pick(rng, [2, 4, 8, 12, 16, 24, 32, 40]),
  );

  return {
    algo: pick(rng, [
      "flow-ribbon",
      "flow-ribbon",
      "branch-flow",
      "branch-flow",
      "backbone-shell",
      "flow-ribbon",
    ]),
    mode: "structural",
    fixedNodeIds,
    baseMass: 1,
    iterations: pick(rng, [80, 100, 120, 140]),
    stabilityThreshold: pick(rng, [0.02, 0.01, 0.006]),
    minVotes,
    minNetScore: Math.min(minNetScore, minVotes),
    edgeFloor: pick(rng, [0.05, 0.1, 0.2, 0.5, 1, 2]),
    scaffoldEdgeCredit: pick(rng, [0.01, 0.02, 0.04, 0.08]),
    scaffoldMode: rng() < 0.7 ? "none" : "per-node",
    tuning: {
      baseLinkDistance,
      minLinkDistance,
      baseLinkStrength: pick(rng, [0.02, 0.05, 0.08, 0.12, 0.2, 0.35]),
      maxLinkStrength: pick(rng, [0.4, 0.8, 1.2, 1.8, 2.5, 3.5, 5]),
      chargeStrength: pick(rng, [-2, -4, -8, -12, -20, -30, -40]),
      centerStrength: pick(rng, [0, 0.002, 0.005, 0.01, 0.02, 0.04]),
      velocityDecay: pick(rng, [0.35, 0.45, 0.55, 0.65, 0.75, 0.85]),
      alphaDecay: pick(rng, [0.005, 0.01, 0.02, 0.03, 0.05]),
      massDamping: pick(rng, [0.02, 0.05, 0.1, 0.15, 0.2, 0.25]),
    },
  };
}

function summarize(entry: SearchEntry) {
  return {
    trial: entry.trial,
    score: entry.score,
    metrics: entry.result.metrics,
    options: entry.result.options,
    view: entry.result.view,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const repoRoot = path.resolve(process.cwd(), "..", "..");
  const inputPath = parseStringArg(args, "input")
    ?? path.resolve(repoRoot, "tmp/layout-snapshot.json");
  const outputDir = parseStringArg(args, "output-dir")
    ?? path.resolve(repoRoot, "tmp/layout-search");
  const trialCount = Math.max(1, Math.floor(parseNumberArg(args, "trials", 60)));
  const keepCount = Math.max(1, Math.floor(parseNumberArg(args, "keep", 5)));
  const seed = Math.floor(parseNumberArg(args, "seed", Date.now()));
  const referencePaths = parseListArg(args, "references");

  const snapshot = JSON.parse(await fs.readFile(inputPath, "utf8")) as LayoutSnapshot;
  const resolvedReferencePaths = (referencePaths.length > 0
    ? referencePaths
    : [
      path.resolve(repoRoot, "image copy.png"),
      path.resolve(repoRoot, "image copy 2.png"),
    ]);
  const references = await loadReferenceImages(resolvedReferencePaths);
  const rng = createRng(seed);
  const best: SearchEntry[] = [];
  const summaries: ReturnType<typeof summarize>[] = [];

  for (let trial = 0; trial < trialCount; trial++) {
    const options = sampleOptions(rng, snapshot.fixedNodeIds);
    const result = runLayoutLab(snapshot, {
      ...options,
      sourceSnapshot: inputPath,
    });
    const referenceScore = scoreResultAgainstReferences(result, references);
    result.view = referenceScore.view;
    result.metrics.referenceScore = referenceScore.score;
    result.metrics.referenceOverlap = referenceScore.overlap;
    result.metrics.renderAspect = referenceScore.renderAspect;
    result.metrics.componentCount = referenceScore.componentCount;
    result.metrics.largestComponentRatio = referenceScore.largestComponentRatio;
    result.metrics.holeCount = referenceScore.holeCount;
    result.metrics.matchedReference = referenceScore.matchedReference;
    result.metrics.score = referenceScore.score;
    const entry = {
      score: referenceScore.score,
      trial,
      result,
    };
    summaries.push(summarize(entry));
    best.push(entry);
    best.sort((a, b) => b.score - a.score);
    if (best.length > keepCount) {
      best.length = keepCount;
    }

    console.log(
      JSON.stringify(
        {
          trial,
          score: entry.score,
          overlap: referenceScore.overlap,
          axisImbalance: entry.result.metrics.axisImbalance,
          componentCount: referenceScore.componentCount,
          activeEdgeCount: entry.result.metrics.activeEdgeCount,
          matchedReference: path.basename(referenceScore.matchedReference),
        },
      ),
    );
  }

  await fs.mkdir(outputDir, { recursive: true });
  const ranking = best.map((entry, index) => ({
    rank: index + 1,
    ...summarize(entry),
    file: `candidate-${String(index + 1).padStart(2, "0")}.json`,
  }));

  await fs.writeFile(
    path.join(outputDir, "summary.json"),
    JSON.stringify(
      {
        inputPath,
        referencePaths: resolvedReferencePaths,
        seed,
        trialCount,
        keepCount,
        ranking,
        allTrials: summaries,
      },
      null,
      2,
    ),
  );

  for (let index = 0; index < best.length; index++) {
    const fileName = `candidate-${String(index + 1).padStart(2, "0")}.json`;
    await fs.writeFile(
      path.join(outputDir, fileName),
      JSON.stringify(best[index].result, null, 2),
    );
  }

  console.log(JSON.stringify({ outputDir, ranking }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
