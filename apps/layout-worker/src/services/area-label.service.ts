import { prisma } from "../plugins/db.js";
import { selectMacroAreas } from "@slopism/shared";
import { readRootAreas } from "./octree.service.js";

const NODE_SAMPLE_LIMIT = 8;
const CHAIN_SAMPLE_LIMIT = 3;
const MAX_NODE_TEXT_LENGTH = 180;
const MAX_CHAIN_TEXT_LENGTH = 220;
const COVERAGE_POOL_LIMIT = 24;
const AREA_MACRO_ENTRY_LIMIT = 6;
const MIN_MACRO_NODE_COUNT = 8;

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "onto",
  "over",
  "under",
  "between",
  "without",
  "within",
  "through",
  "their",
  "there",
  "these",
  "those",
  "your",
  "about",
  "after",
  "before",
  "because",
  "being",
  "been",
  "have",
  "has",
  "had",
  "were",
  "was",
  "will",
  "would",
  "could",
  "should",
  "shall",
  "might",
  "must",
  "than",
  "then",
  "them",
  "they",
  "you",
  "our",
  "out",
  "off",
  "not",
  "but",
  "its",
  "it",
  "of",
  "in",
  "on",
  "to",
  "is",
  "are",
  "be",
  "or",
  "as",
  "an",
  "a",
]);

export type AreaLabelTarget = {
  id: string;
  label: string;
  nodeCount: number;
  density: number;
  x: number;
  y: number;
  z: number;
};

export type AreaLabelContext = {
  areaId: string;
  existingLabel: string;
  nodeCount: number;
  density: number;
  nodeSamples: string[];
  chainSamples: string[];
};

type TextNode = {
  id: string;
  text: string;
  x: number;
  y: number;
  z: number;
  degree: number;
  signal: number;
};

type CoverageCandidate = {
  id: string;
  text: string;
  score: number;
  tokens: string[];
};

function truncateText(text: string, maxLength: number): string {
  return text.length <= maxLength
    ? text
    : `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

function extractText(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const text = (payload as { text?: unknown }).text;
  if (typeof text !== "string") return null;
  const trimmed = text.replace(/\s+/g, " ").trim();
  return trimmed.length > 0 ? trimmed : null;
}

function distanceSquared(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
}

function tokenizeText(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .match(/[\p{L}\p{N}]{3,}/gu) ?? [],
    ),
  ).filter((token) => !STOPWORDS.has(token));
}

function findNearestAreaId(
  node: { x: number; y: number; z: number },
  areas: AreaLabelTarget[],
): string | null {
  let bestId: string | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const area of areas) {
    const dist = distanceSquared(node, area);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestId = area.id;
    }
  }

  return bestId;
}

function isGenericAreaLabel(label: string): boolean {
  return label.trim().length === 0;
}

function scoreNodeForArea(
  area: AreaLabelTarget,
  node: TextNode,
): number {
  const dist = Math.sqrt(distanceSquared(area, node));
  return node.signal * 2 + node.degree - dist * 0.02;
}

function selectCoverageSamples(
  candidates: CoverageCandidate[],
  limit: number,
): string[] {
  const pool = [...candidates]
    .sort((a, b) => b.score - a.score || b.text.length - a.text.length)
    .slice(0, Math.max(limit, COVERAGE_POOL_LIMIT));
  const covered = new Set<string>();
  const chosen: string[] = [];

  while (pool.length > 0 && chosen.length < limit) {
    let bestIndex = 0;
    let bestScore = Number.NEGATIVE_INFINITY;

    for (let index = 0; index < pool.length; index++) {
      const candidate = pool[index];
      const newTokenCount = candidate.tokens.filter((token) => !covered.has(token)).length;
      const total = candidate.score + newTokenCount * 8;
      if (total > bestScore) {
        bestScore = total;
        bestIndex = index;
      }
    }

    const [picked] = pool.splice(bestIndex, 1);
    if (!picked) break;
    chosen.push(picked.text);
    for (const token of picked.tokens) {
      covered.add(token);
    }
  }

  return chosen;
}

export async function fetchAreaLabelTargets(options?: {
  limit?: number;
  onlyGeneric?: boolean;
}): Promise<AreaLabelTarget[]> {
  const areas = await readRootAreas();
  const limit = Math.max(1, options?.limit ?? AREA_MACRO_ENTRY_LIMIT);
  const selected = selectMacroAreas(areas, {
    limit,
    minNodeCount: MIN_MACRO_NODE_COUNT,
  });
  return (options?.onlyGeneric ?? true)
    ? selected.filter((area) => isGenericAreaLabel(area.label))
    : selected;
}

export async function fetchAreaLabelContext(
  areaId: string,
): Promise<AreaLabelContext | null> {
  const areas = await readRootAreas();
  const area = areas.find((entry) => entry.id === areaId);
  if (!area) return null;

  const nodeRows = await prisma.node.findMany({
    where: {
      mediaType: "text",
      layoutX: { not: null },
      layoutY: { not: null },
      layoutZ: { not: null },
    },
    select: {
      id: true,
      payload: true,
      layoutX: true,
      layoutY: true,
      layoutZ: true,
      _count: {
        select: {
          parentEdges: true,
          childEdges: true,
        },
      },
      parentEdges: {
        select: { creditScore: true },
        take: 6,
        orderBy: { creditScore: "desc" },
      },
      childEdges: {
        select: { creditScore: true },
        take: 6,
        orderBy: { creditScore: "desc" },
      },
    },
  });

  const candidateAreas = areas.map((entry) => ({
    id: entry.id,
    label: entry.label,
    nodeCount: entry.nodeCount,
    density: entry.density,
    x: entry.x,
    y: entry.y,
    z: entry.z,
  }));

  const areaNodeIds = new Set<string>();
  const scoredNodes: CoverageCandidate[] = [];

  for (const node of nodeRows) {
    const text = extractText(node.payload);
    if (!text) continue;
    const nearestAreaId = findNearestAreaId(
      { x: node.layoutX!, y: node.layoutY!, z: node.layoutZ! },
      candidateAreas,
    );
    if (nearestAreaId !== areaId) continue;

    areaNodeIds.add(node.id);
    const signal = [...node.parentEdges, ...node.childEdges].reduce(
      (sum, edge) => sum + Math.max(edge.creditScore, 0),
      0,
    );
    const scoredNode: TextNode = {
      id: node.id,
      text: truncateText(text, MAX_NODE_TEXT_LENGTH),
      x: node.layoutX!,
      y: node.layoutY!,
      z: node.layoutZ!,
      degree: node._count.parentEdges + node._count.childEdges,
      signal,
    };
    scoredNodes.push({
      id: scoredNode.id,
      text: scoredNode.text,
      score: scoreNodeForArea(area, scoredNode),
      tokens: tokenizeText(scoredNode.text),
    });
  }

  const rankedNodes = [...scoredNodes]
    .sort((a, b) => b.score - a.score || b.text.length - a.text.length)
    .slice(0, COVERAGE_POOL_LIMIT);
  const anchorNodeIds = new Set(rankedNodes.slice(0, 12).map((entry) => entry.id));
  const nodeSamples = selectCoverageSamples(rankedNodes, NODE_SAMPLE_LIMIT);

  const chainRows = await prisma.chain.findMany({
    where: {
      fullText: { not: null },
    },
    select: {
      fullText: true,
      totalScore: true,
      chainNodes: {
        select: {
          nodeId: true,
        },
      },
    },
  });

  const chainSamples = selectCoverageSamples(
    chainRows
    .map((chain) => {
      const text = chain.fullText?.replace(/\s+/g, " ").trim();
      if (!text) return null;
      const overlapCount = chain.chainNodes.reduce(
        (count, chainNode) => count + Number(areaNodeIds.has(chainNode.nodeId)),
        0,
      );
      if (overlapCount === 0) return null;
      const overlapRatio = overlapCount / Math.max(1, chain.chainNodes.length);
      if (overlapRatio < 0.34) return null;
      const anchorOverlap = chain.chainNodes.reduce(
        (count, chainNode) => count + Number(anchorNodeIds.has(chainNode.nodeId)),
        0,
      );
      return {
        id: `${overlapCount}:${chain.totalScore}:${text.slice(0, 24)}`,
        text: truncateText(text, MAX_CHAIN_TEXT_LENGTH),
        score:
          overlapRatio * 30
          + overlapCount * 4
          + anchorOverlap * 6
          + Math.log1p(Math.max(chain.totalScore, 0)) * 2,
        tokens: tokenizeText(text),
      };
    })
    .filter((entry): entry is CoverageCandidate => entry !== null),
    CHAIN_SAMPLE_LIMIT,
  );

  return {
    areaId: area.id,
    existingLabel: area.label,
    nodeCount: area.nodeCount,
    density: area.density,
    nodeSamples,
    chainSamples,
  };
}
