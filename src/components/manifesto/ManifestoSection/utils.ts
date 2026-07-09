import type { ManifestoSectionData, DemandBlock } from "./types";

/** Parse "**Title.** Body text" blocks out of the demands section text. */
export function parseDemands(text: string): { intro: string; demands: DemandBlock[] } {
  const lines = text.split("\n\n");
  const intro = lines[0] ?? "";
  const demands: DemandBlock[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const match = line.match(/^\*\*(.+?)[.:]*\*\*[.:]*\s+([\s\S]+)$/);
    if (match) {
      const [, rawTitle, body] = match;
      const title = (rawTitle ?? "").replace(/[.:]+$/, "");
      demands.push({ title, body: body ?? "" });
    } else {
      const last = demands[demands.length - 1];
      if (last) {
        last.body += "\n\n" + line;
      }
    }
  }

  return { intro, demands };
}

/** Split closing text into prose paragraphs and the final centered block. */
export function parseClosing(text: string) {
  const paragraphs = text.split("\n\n").filter(Boolean);
  const proseEnd = paragraphs.length - 3;
  return {
    prose: paragraphs.slice(0, proseEnd).join("\n\n"),
    closing: paragraphs.slice(proseEnd),
  };
}

const MODEL_ICON: Record<string, string> = {
  Claude: "/icons/models/claude.svg",
  GPT: "/icons/models/gpt.svg",
  DeepSeek: "/icons/models/deepseek.svg",
  Gemini: "/icons/models/gemini.svg",
  Grok: "/icons/models/grok.svg",
};

export function getModelIcon(model: string): string | null {
  return MODEL_ICON[model] ?? null;
}

/** Unique writer model names (source_voices only, not the curator). */
export function getWriterModels(data: ManifestoSectionData): string[] {
  const models = new Set<string>();
  data.source_voices?.forEach((sv) => models.add(sv.model));
  return [...models];
}

export function getCuratorModel(data: ManifestoSectionData): string | null {
  return data.selected_synthesis?.model ?? data.attribution?.model ?? null;
}

export function buildAttributionLabel(data: ManifestoSectionData): string | null {
  const curator = getCuratorModel(data);
  const writers = data.source_voices?.map((sv) => sv.model) ?? [];

  if (!curator && writers.length === 0) return null;

  const parts: string[] = [];
  if (writers.length > 0) parts.push(`Written by ${writers.join(", ")}`);
  if (curator) parts.push(`Curated by ${curator}`);
  return parts.join(" · ");
}
