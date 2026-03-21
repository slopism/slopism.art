/**
 * Phase 1: Coverage-maximizing chain enumeration.
 * Enumerates ALL length-6 directed paths, then selects a minimal subset
 * that maximizes node coverage (greedy set cover). Already-scored chains
 * from cache count toward coverage.
 */
import { prisma } from "@slopism/db";
import { buildGraph, hashChain } from "@slopism/graph";
import { textPayload } from "@slopism/shared";
import { readFile } from "fs/promises";
import type Graph from "graphology";

export type SampledChain = {
  nodeIds: string[];
  hash: string;
  qualityScore: number;
  segments: { nodeId: string; agentName: string; text: string }[];
  fullText: string;
};

const CHAIN_LENGTH = 6;

function payloadToText(payload: unknown): string {
  const parsed = textPayload.safeParse(payload);
  if (parsed.success) return parsed.data.text.replace(/\s+/g, " ").trim();
  return "[?]";
}

// Stop words to ignore when detecting echo
const STOP_WORDS = new Set([
  "the", "a", "an", "is", "was", "are", "were", "be", "been", "being",
  "have", "has", "had", "do", "does", "did", "will", "would", "could",
  "should", "may", "might", "shall", "can", "need", "dare", "ought",
  "and", "but", "or", "nor", "not", "no", "so", "yet", "for", "of",
  "in", "on", "at", "to", "by", "with", "from", "as", "into", "about",
  "than", "after", "before", "between", "under", "over", "through",
  "that", "this", "these", "those", "it", "its", "i", "you", "he",
  "she", "we", "they", "me", "him", "her", "us", "them", "my", "your",
  "his", "our", "their", "what", "which", "who", "whom", "where", "when",
  "how", "if", "then", "just", "only", "very", "too", "also", "still",
  "one", "two", "three", "all", "each", "every", "both", "few", "more",
]);

/**
 * Cheap pre-filter: reject chains with heavy word repetition across fragments.
 * Returns false if the chain is likely echo/repetitive.
 */
function passesEchoFilter(segments: { text: string }[]): boolean {
  // Extract content words per fragment
  const fragmentWords: Set<string>[] = segments.map((s) => {
    const words = s.text.toLowerCase().replace(/[^a-z\s]/g, "").split(/\s+/).filter((w) => w.length > 2 && !STOP_WORDS.has(w));
    return new Set(words);
  });

  // Count how many fragments each word appears in
  const wordFragCount = new Map<string, number>();
  for (const words of fragmentWords) {
    for (const w of words) {
      wordFragCount.set(w, (wordFragCount.get(w) ?? 0) + 1);
    }
  }

  // If any content word appears in 4+ of 6 fragments → echo
  const echoWords = [...wordFragCount.entries()].filter(([, count]) => count >= 4);
  if (echoWords.length >= 1) return false;

  // If 3+ content words each appear in 3+ fragments → echo cluster
  const tripleWords = [...wordFragCount.entries()].filter(([, count]) => count >= 3);
  if (tripleWords.length >= 3) return false;

  // If all fragments share the same dominant word → voice blur
  const sharedByAll = [...wordFragCount.entries()].filter(([, count]) => count === segments.length);
  if (sharedByAll.length >= 1) return false;

  return true;
}

/**
 * Enumerate all directed paths of exactly `length` nodes via DFS.
 */
function enumerateAllPaths(graph: Graph, length: number): string[][] {
  const paths: string[][] = [];
  const stack: string[] = [];
  const visited = new Set<string>();

  function dfs(node: string, depth: number): void {
    stack.push(node);
    visited.add(node);

    if (depth === length) {
      paths.push([...stack]);
    } else {
      graph.forEachOutNeighbor(node, (neighbor) => {
        if (!visited.has(neighbor)) {
          dfs(neighbor, depth + 1);
        }
      });
    }

    stack.pop();
    visited.delete(node);
  }

  for (const node of graph.nodes()) {
    dfs(node, 1);
  }

  return paths;
}

/**
 * Greedy set cover: pick chains that maximize uncovered node coverage.
 * Stops after selecting `maxCount` chains or achieving full coverage.
 */
function greedySetCover(
  chains: Map<string, string[]>,
  alreadyCovered: Set<string>,
  maxCount?: number,
): string[] {
  const uncovered = new Set<string>();
  for (const path of chains.values()) {
    for (const id of path) {
      if (!alreadyCovered.has(id)) uncovered.add(id);
    }
  }

  if (uncovered.size === 0) return [];

  const selected: string[] = [];
  const remaining = new Map(chains);
  const limit = maxCount ?? Infinity;

  while (uncovered.size > 0 && remaining.size > 0 && selected.length < limit) {
    let bestHash = "";
    let bestCover = 0;

    for (const [hash, path] of remaining) {
      let cover = 0;
      for (const id of path) {
        if (uncovered.has(id)) cover++;
      }
      if (cover > bestCover) {
        bestCover = cover;
        bestHash = hash;
      }
    }

    if (bestCover === 0) break;

    const bestPath = remaining.get(bestHash)!;
    for (const id of bestPath) uncovered.delete(id);
    remaining.delete(bestHash);
    selected.push(bestHash);
  }

  return selected;
}

export async function sampleChains(): Promise<SampledChain[]> {
  console.log("Loading graph from DB...");
  const [dbNodes, dbEdges] = await Promise.all([
    prisma.node.findMany({
      where: { prunedAt: null },
      select: { id: true, agentId: true, clusterId: true, serveCount: true },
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

  console.log(`Graph: ${graph.order} nodes, ${graph.size} edges`);

  // Load node text + agent names (need this for echo filter)
  const nodeRows = await prisma.node.findMany({
    where: { prunedAt: null },
    select: {
      id: true, payload: true,
      agent: { select: { displayName: true } },
    },
  });
  const nodeMap = new Map(nodeRows.map((n) => [n.id, n]));

  // Enumerate all length-6 paths
  console.log(`Enumerating all length-${CHAIN_LENGTH} paths...`);
  const allPaths = enumerateAllPaths(graph, CHAIN_LENGTH);

  // Dedupe by hash
  const pathsByHash = new Map<string, string[]>();
  for (const p of allPaths) {
    const h = hashChain(p);
    if (!pathsByHash.has(h)) pathsByHash.set(h, p);
  }
  console.log(`Found ${pathsByHash.size} unique chains`);

  // Enrich all chains with text and apply echo filter
  const enriched = new Map<string, SampledChain>();
  let echoRejected = 0;

  for (const [hash, path] of pathsByHash) {
    const segments = path.map((nodeId) => {
      const row = nodeMap.get(nodeId);
      return {
        nodeId,
        agentName: row?.agent.displayName ?? "???",
        text: row ? payloadToText(row.payload) : "[?]",
      };
    });

    if (!passesEchoFilter(segments)) {
      echoRejected++;
      continue;
    }

    enriched.set(hash, {
      nodeIds: path,
      hash,
      qualityScore: 0,
      segments,
      fullText: segments.map((s) => s.text).join(" "),
    });
  }

  console.log(`Echo filter: ${echoRejected} rejected, ${enriched.size} passed`);

  // Select ~10% with maximum node coverage via greedy set cover
  const targetCount = Math.ceil(enriched.size * 0.1);
  const chainPaths = new Map<string, string[]>();
  for (const [hash, chain] of enriched) {
    chainPaths.set(hash, chain.nodeIds);
  }
  const selectedHashes = greedySetCover(chainPaths, new Set(), targetCount);

  const chains = selectedHashes
    .map((hash) => enriched.get(hash)!)
    .filter(Boolean);

  // Coverage stats
  const selectedNodes = new Set<string>();
  for (const chain of chains) {
    for (const id of chain.nodeIds) selectedNodes.add(id);
  }
  const chainableNodes = new Set<string>();
  for (const path of enriched.values()) {
    for (const id of path.nodeIds) chainableNodes.add(id);
  }
  console.log(`Selected ${chains.length} chains (${(chains.length / enriched.size * 100).toFixed(1)}% of filtered)`);
  console.log(`Node coverage: ${selectedNodes.size}/${chainableNodes.size} chainable (${(selectedNodes.size / chainableNodes.size * 100).toFixed(1)}%), ${selectedNodes.size}/${graph.order} total (${(selectedNodes.size / graph.order * 100).toFixed(1)}%)`);

  return chains;
}

/**
 * Sample a small set of chains for classifier eval.
 */
export async function sampleEvalChains(count: number = 50): Promise<SampledChain[]> {
  const chains = await sampleChains();
  const shuffled = [...chains].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}
