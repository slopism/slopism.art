import fs from "node:fs/promises";
import path from "node:path";
import type { SimulationTuning } from "./layout/simulation.js";
import { runLayoutLab } from "./lab/run.js";
import { DEFAULT_STRUCTURAL_CONFIG } from "./lab/structural.js";
import type { LayoutSnapshot } from "./lab/types.js";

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

function parseMode(args: string[]): "all" | "structural" {
  const raw = parseStringArg(args, "mode");
  return raw === "all" ? "all" : "structural";
}

async function main() {
  const args = process.argv.slice(2);
  const inputPath = parseStringArg(args, "input")
    ?? path.resolve(process.cwd(), "tmp/layout-snapshot.json");
  const outputPath = parseStringArg(args, "output")
    ?? path.resolve(process.cwd(), "tmp/layout-result.json");
  const mode = parseMode(args);
  const algoArg = parseStringArg(args, "algo");
  const algo = algoArg === "backbone-shell" || algoArg === "branch-flow" || algoArg === "flow-ribbon"
    ? algoArg
    : "force-global";

  const snapshot = JSON.parse(await fs.readFile(inputPath, "utf8")) as LayoutSnapshot;
  const fixedNodeIds = (parseStringArg(args, "fixed-ids")?.split(",") ?? snapshot.fixedNodeIds)
    .map((id) => id.trim())
    .filter(Boolean);

  const structuralConfig = {
    minVotes: Math.max(0, Math.floor(parseNumberArg(args, "min-votes", DEFAULT_STRUCTURAL_CONFIG.minVotes))),
    minNetScore: Math.floor(parseNumberArg(args, "min-net-score", DEFAULT_STRUCTURAL_CONFIG.minNetScore)),
    edgeFloor: Math.max(0.001, parseNumberArg(args, "edge-floor", DEFAULT_STRUCTURAL_CONFIG.edgeFloor)),
    scaffoldEdgeCredit: Math.max(
      0.001,
      parseNumberArg(args, "scaffold-credit", DEFAULT_STRUCTURAL_CONFIG.scaffoldEdgeCredit),
    ),
    scaffoldMode: parseStringArg(args, "scaffold") === "none" ? "none" : "per-node",
  } as const;

  const tuning: Partial<SimulationTuning> = {
    baseLinkDistance: parseNumberArg(args, "base-link-distance", 72),
    minLinkDistance: parseNumberArg(args, "min-link-distance", 24),
    baseLinkStrength: parseNumberArg(args, "base-link-strength", 0.08),
    maxLinkStrength: parseNumberArg(args, "max-link-strength", 1.8),
    chargeStrength: parseNumberArg(args, "charge-strength", -10),
    centerStrength: parseNumberArg(args, "center-strength", 0.04),
    velocityDecay: parseNumberArg(args, "velocity-decay", 0.6),
    alphaDecay: parseNumberArg(args, "alpha-decay", 0.02),
    massDamping: parseNumberArg(args, "mass-damping", 0.15),
  };

  const result = runLayoutLab(snapshot, {
    algo,
    mode,
    fixedNodeIds,
    baseMass: parseNumberArg(args, "base-mass", 1),
    iterations: parseNumberArg(args, "iterations", 100),
    stabilityThreshold: parseNumberArg(args, "stability-threshold", 0.01),
    minVotes: structuralConfig.minVotes,
    minNetScore: structuralConfig.minNetScore,
    edgeFloor: structuralConfig.edgeFloor,
    scaffoldEdgeCredit: structuralConfig.scaffoldEdgeCredit,
    scaffoldMode: structuralConfig.scaffoldMode,
    tuning,
    sourceSnapshot: inputPath,
  });

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ outputPath, metrics: result.metrics }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
