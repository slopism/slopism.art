import OpenAI from "openai";
import { settings } from "./settings.js";
import { rebuildOctreeFromCurrentPositions } from "./replay-helpers.js";
import { rebuildClustersFromCurrentPositions } from "./services/cluster-rebuild.service.js";
import {
  fetchClusterLabelContext,
  fetchClusterLabelTargets,
  writeClusterLabel,
} from "./services/cluster-label.service.js";
import { buildLabelingMessages, normalizeLabel } from "./labeling/prompt.js";

type ParsedArgs = {
  limit: number;
  minNodeCount: number;
  onlyMissing: boolean;
  dryRun: boolean;
};

function parseBooleanFlag(args: string[], name: string): boolean {
  return args.includes(`--${name}`);
}

function parseNumberArg(args: string[], name: string, fallback: number): number {
  const arg = args.find((value) => value.startsWith(`--${name}=`));
  if (!arg) return fallback;
  const parsed = Number(arg.slice(name.length + 3));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseArgs(): ParsedArgs {
  const args = process.argv.slice(2);
  return {
    limit: Math.max(1, Math.floor(parseNumberArg(args, "limit", 12))),
    minNodeCount: Math.max(1, Math.floor(parseNumberArg(args, "min-node-count", 12))),
    onlyMissing: !parseBooleanFlag(args, "all"),
    dryRun: parseBooleanFlag(args, "dry-run"),
  };
}

async function requestLabel(
  client: OpenAI,
  clusterId: string,
  context: Awaited<ReturnType<typeof fetchClusterLabelContext>>,
): Promise<string> {
  if (!context) {
    throw new Error(`Missing context for cluster ${clusterId}`);
  }
  const completion = await client.chat.completions.create({
    model: settings.OPENAI_LABEL_MODEL,
    temperature: 0.4,
    response_format: { type: "json_object" },
    messages: buildLabelingMessages(context),
  });
  const content = completion.choices[0]?.message?.content;
  if (!content) {
    throw new Error(`Empty OpenAI response for cluster ${clusterId}`);
  }
  const parsed = JSON.parse(content) as { label?: unknown };
  if (typeof parsed.label !== "string") {
    throw new Error(`OpenAI response missing label for cluster ${clusterId}`);
  }
  return normalizeLabel(parsed.label);
}

async function main() {
  if (!settings.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is required to generate cluster labels");
  }

  const args = parseArgs();
  const clusterRebuild = await rebuildClustersFromCurrentPositions();
  console.log(
    `[cluster-label] rebuilt clusters: ${clusterRebuild.clusters} clusters, ${clusterRebuild.clusteredNodes} clustered nodes, ${clusterRebuild.noiseNodes} noise nodes`,
  );
  const client = new OpenAI({ apiKey: settings.OPENAI_API_KEY });
  const targets = await fetchClusterLabelTargets({
    limit: args.limit,
    minNodeCount: args.minNodeCount,
    onlyMissing: args.onlyMissing,
  });

  let updated = 0;
  for (const target of targets) {
    const context = await fetchClusterLabelContext(target.id);
    if (!context) continue;
    if (context.nodeSamples.length === 0 && context.chainSamples.length === 0) {
      continue;
    }
    const label = await requestLabel(client, target.id, context);
    console.log(
      `[cluster-label] ${target.id} (${target.nodeCount} nodes) -> ${label}`,
    );
    if (!args.dryRun) {
      await writeClusterLabel(target.id, label);
      updated += 1;
    }
  }

  if (!args.dryRun && updated > 0) {
    await rebuildOctreeFromCurrentPositions();
  }

  console.log(
    JSON.stringify(
      {
        targets: targets.length,
        updated,
        dryRun: args.dryRun,
        model: settings.OPENAI_LABEL_MODEL,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
