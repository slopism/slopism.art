import OpenAI from "openai";
import { buildLabelingMessages, normalizeLabel } from "../labeling/prompt.js";
import { settings } from "../settings.js";
import {
  fetchAreaLabelContext,
  fetchAreaLabelTargets,
} from "./area-label.service.js";
import {
  readRootAreaLabelMeta,
  writeRootAreaLabels,
} from "./octree.service.js";

export type AreaLabelGenerationResult = {
  targets: number;
  updated: number;
  model: string;
  skipped: "no-key" | "unchanged" | null;
};

function buildSignature(
  targets: Array<{
    id: string;
    nodeCount: number;
    density: number;
  }>,
): string {
  return JSON.stringify(
    targets.map((target) => ({
      id: target.id,
      nodeCount: target.nodeCount,
      density: Number(target.density.toFixed(4)),
    })),
  );
}

async function requestLabel(
  client: OpenAI,
  areaId: string,
  context: Awaited<ReturnType<typeof fetchAreaLabelContext>>,
): Promise<string> {
  if (!context) {
    throw new Error(`Missing context for area ${areaId}`);
  }
  const completion = await client.chat.completions.create({
    model: settings.OPENAI_LABEL_MODEL,
    temperature: 0.4,
    response_format: { type: "json_object" },
    messages: buildLabelingMessages(context),
  });
  const content = completion.choices[0]?.message?.content;
  if (!content) {
    throw new Error(`Empty OpenAI response for area ${areaId}`);
  }
  const parsed = JSON.parse(content) as { label?: unknown };
  if (typeof parsed.label !== "string") {
    throw new Error(`OpenAI response missing label for area ${areaId}`);
  }
  return normalizeLabel(parsed.label);
}

export async function generateMacroAreaLabels(options?: {
  limit?: number;
  force?: boolean;
  dryRun?: boolean;
}): Promise<AreaLabelGenerationResult> {
  if (!settings.OPENAI_API_KEY) {
    return {
      targets: 0,
      updated: 0,
      model: settings.OPENAI_LABEL_MODEL,
      skipped: "no-key",
    };
  }

  const limit = Math.max(1, options?.limit ?? 6);
  const targets = await fetchAreaLabelTargets({
    limit,
    onlyGeneric: !options?.force,
  });
  const currentMacroTargets = await fetchAreaLabelTargets({
    limit,
    onlyGeneric: false,
  });
  const signature = buildSignature(currentMacroTargets);
  const currentMeta = await readRootAreaLabelMeta();
  const allLabeled = currentMacroTargets.every((target) => target.label.trim().length > 0);

  if (!options?.force && allLabeled && currentMeta?.signature === signature) {
    return {
      targets: currentMacroTargets.length,
      updated: 0,
      model: settings.OPENAI_LABEL_MODEL,
      skipped: "unchanged",
    };
  }

  const client = new OpenAI({ apiKey: settings.OPENAI_API_KEY });
  const nextLabels = new Map<string, string>();

  for (const target of currentMacroTargets) {
    const context = await fetchAreaLabelContext(target.id);
    if (!context) continue;
    if (context.nodeSamples.length === 0 && context.chainSamples.length === 0) {
      continue;
    }
    const label = await requestLabel(client, target.id, context);
    console.log(`[area-label] ${target.id} (${target.nodeCount} nodes) -> ${label}`);
    if (!options?.dryRun) {
      nextLabels.set(target.id, label);
    }
  }

  const updated = options?.dryRun
    ? 0
    : await writeRootAreaLabels(nextLabels, {
      replaceAll: true,
      meta: {
        signature,
        selectedIds: currentMacroTargets.map((target) => target.id),
        updatedAt: new Date().toISOString(),
      },
    });

  return {
    targets: currentMacroTargets.length,
    updated,
    model: settings.OPENAI_LABEL_MODEL,
    skipped: null,
  };
}
