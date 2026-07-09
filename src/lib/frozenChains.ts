import fs from "node:fs";
import path from "node:path";
import type { ChainCandidateResponse } from "./chainTypes";
import { getChainNodeIds, getChainSlug } from "./chainSlug";

const DATA_DIR = path.join(process.cwd(), "public", "data");

export type FrozenChainEntry = {
  slug: string;
  candidate: ChainCandidateResponse;
  nodeIds: string[];
  text: string;
  title: string;
  description: string;
};

let cachedEntries: FrozenChainEntry[] | null = null;

function readBestChains(): ChainCandidateResponse[] {
  const raw = fs.readFileSync(path.join(DATA_DIR, "best-chains.json"), "utf8");
  return JSON.parse(raw) as ChainCandidateResponse[];
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function getChainText(candidate: ChainCandidateResponse): string {
  return normalizeWhitespace(
    candidate.nodes
      .map((entry) => entry.node.payload?.text ?? "")
      .filter(Boolean)
      .join(" "),
  );
}

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  const sliced = value.slice(0, maxLength - 1);
  const boundary = Math.max(sliced.lastIndexOf(" "), Math.floor(maxLength * 0.72));
  return `${sliced.slice(0, boundary).trim()}...`;
}

function getTitle(text: string): string {
  const sentence = text.match(/^.+?[.!?](\s|$)/)?.[0] ?? text;
  return truncate(normalizeWhitespace(sentence), 72);
}

export function getFrozenChainEntries(): FrozenChainEntry[] {
  if (cachedEntries) return cachedEntries;

  const bySlug = new Map<string, FrozenChainEntry>();
  for (const candidate of readBestChains()) {
    const nodeIds = getChainNodeIds(candidate);
    if (nodeIds.length < 2) continue;
    const slug = getChainSlug(candidate);
    if (bySlug.has(slug)) continue;
    const text = getChainText(candidate);
    bySlug.set(slug, {
      slug,
      candidate,
      nodeIds,
      text,
      title: getTitle(text),
      description: truncate(text, 190),
    });
  }

  cachedEntries = Array.from(bySlug.values());
  return cachedEntries;
}

export function getFrozenChainBySlug(slug: string): FrozenChainEntry | null {
  return getFrozenChainEntries().find((entry) => entry.slug === slug) ?? null;
}
