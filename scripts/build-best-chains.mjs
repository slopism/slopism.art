import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "public", "data");
const OUTPUT_FILE = path.join(DATA_DIR, "best-chains.json");

const SAMPLE_MODES = ["new", "random", "hot"];
const TARGET_CHAINS = 100;
const MIN_NODES = 3;
const MAX_NODES = 12;
const BRANCH_LIMIT = 8;
const ARCHIVE_CREATED_AT = "";

function hasText(node) {
  return typeof node?.t === "string" && node.t.trim().length > 0;
}

function normalizeText(value) {
  return value.replace(/\s+/g, " ").trim();
}

function edgeState(edge) {
  if (edge.netScore > 0) return "affirmed";
  if (edge.voteCount > 0) return "contested";
  if (edge.netScore < 0) return "rejected";
  return "nascent";
}

function edgeSignal(edge) {
  return {
    state: edgeState(edge),
    voteCount: edge.voteCount,
    netScore: edge.netScore,
    creditScore: edge.creditScore,
  };
}

function edgeRank(edge) {
  return edge.netScore * 1_000 + edge.creditScore * 100 + edge.voteCount * 20 + 5;
}

function candidateRank(candidate) {
  return (
    candidate.netScore * 1_000 +
    candidate.creditScore * 100 +
    candidate.voteCount * 20 +
    candidate.nodeIds.length * 5
  );
}

function candidateSort(a, b) {
  return (
    candidateRank(b) - candidateRank(a) ||
    b.nodeIds.length - a.nodeIds.length ||
    b.netScore - a.netScore ||
    b.voteCount - a.voteCount
  );
}

function candidateKey(candidate) {
  return candidate.nodeIds.join(",");
}

async function readJson(fileName) {
  return JSON.parse(await fs.readFile(path.join(DATA_DIR, fileName), "utf8"));
}

async function readSamples() {
  const samples = [];
  for (const mode of SAMPLE_MODES) {
    try {
      samples.push(...await readJson(`sample-${mode}.json`));
    } catch {
      // Historical samples improve metadata but are not required to rank chains.
    }
  }
  return samples;
}

function buildSampleMetadata(samples) {
  const nodeMeta = new Map();
  const chainMeta = new Map();

  for (const chain of samples) {
    const nodeIds = chain.nodes.map((entry) => entry.node.id).filter(Boolean);
    if (nodeIds.length > 0) {
      chainMeta.set(nodeIds.join(","), {
        chainId: chain.chainId ?? null,
        materialized: Boolean(chain.materialized),
        totalScore: chain.totalScore ?? null,
      });
    }

    for (const entry of chain.nodes) {
      const node = entry.node;
      if (!node?.id || nodeMeta.has(node.id)) continue;
      nodeMeta.set(node.id, {
        agentId: node.agentId ?? "",
        agentDisplayName: node.agentDisplayName ?? "",
        createdAt: node.createdAt ?? "",
      });
    }
  }

  return { nodeMeta, chainMeta };
}

function buildRankedEdges(nodes, edges) {
  const ranked = edges
    .filter((edge) => (
      edge.voteCount > 0 &&
      edge.netScore >= 0 &&
      edge.creditScore > 0.01 &&
      hasText(nodes[edge.parentId]) &&
      hasText(nodes[edge.childId])
    ))
    .sort((a, b) => edgeRank(b) - edgeRank(a));

  const byParent = new Map();
  for (const edge of ranked) {
    const list = byParent.get(edge.parentId) ?? [];
    list.push(edge);
    byParent.set(edge.parentId, list);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => edgeRank(b) - edgeRank(a));
  }

  return byParent;
}

function collectCandidates(byParent) {
  const candidates = new Map();

  function visit(nodeIds, edges, totals) {
    if (nodeIds.length >= MIN_NODES) {
      const key = nodeIds.join(",");
      const candidate = {
        nodeIds: [...nodeIds],
        edges: [...edges],
        ...totals,
      };
      const existing = candidates.get(key);
      if (!existing || candidateRank(candidate) > candidateRank(existing)) {
        candidates.set(key, candidate);
      }
    }

    if (nodeIds.length >= MAX_NODES) return;
    const outgoing = byParent.get(nodeIds[nodeIds.length - 1]) ?? [];
    for (const edge of outgoing.slice(0, BRANCH_LIMIT)) {
      if (nodeIds.includes(edge.childId)) continue;
      nodeIds.push(edge.childId);
      edges.push(edge);
      visit(nodeIds, edges, {
        voteCount: totals.voteCount + edge.voteCount,
        netScore: totals.netScore + edge.netScore,
        creditScore: totals.creditScore + edge.creditScore,
      });
      edges.pop();
      nodeIds.pop();
    }
  }

  for (const parentId of byParent.keys()) {
    visit([parentId], [], { voteCount: 0, netScore: 0, creditScore: 0 });
  }

  return [...candidates.values()].sort(candidateSort);
}

function containsSubpath(containerIds, childIds) {
  if (childIds.length > containerIds.length) return false;
  for (let start = 0; start <= containerIds.length - childIds.length; start += 1) {
    let matches = true;
    for (let offset = 0; offset < childIds.length; offset += 1) {
      if (containerIds[start + offset] !== childIds[offset]) {
        matches = false;
        break;
      }
    }
    if (matches) return true;
  }
  return false;
}

function isStrictSubpath(candidate, container) {
  return (
    candidate.nodeIds.length < container.nodeIds.length &&
    containsSubpath(container.nodeIds, candidate.nodeIds)
  );
}

function getMaximalCandidates(candidates) {
  return candidates
    .filter((candidate) => !candidates.some((other) => isStrictSubpath(candidate, other)))
    .sort(candidateSort);
}

function selectBestCandidates(candidates) {
  const maximal = getMaximalCandidates(candidates);
  const selected = [];
  const selectedKeys = new Set();

  for (const candidate of maximal) {
    selected.push(candidate);
    selectedKeys.add(candidateKey(candidate));
  }

  const groups = new Map();
  for (const candidate of candidates) {
    const key = candidateKey(candidate);
    if (selectedKeys.has(key)) continue;
    const container = maximal.find((entry) => containsSubpath(entry.nodeIds, candidate.nodeIds));
    const groupKey = container ? candidateKey(container) : "__ungrouped";
    const group = groups.get(groupKey) ?? [];
    group.push(candidate);
    groups.set(groupKey, group);
  }

  for (const group of groups.values()) {
    group.sort(candidateSort);
  }

  const groupOrder = [
    ...maximal.map(candidateKey).filter((key) => groups.has(key)),
    ...(groups.has("__ungrouped") ? ["__ungrouped"] : []),
  ];

  while (selected.length < TARGET_CHAINS) {
    let added = false;
    for (const groupKey of groupOrder) {
      const group = groups.get(groupKey);
      if (!group || group.length === 0) continue;
      const candidate = group.shift();
      if (!candidate || selectedKeys.has(candidateKey(candidate))) continue;
      selected.push(candidate);
      selectedKeys.add(candidateKey(candidate));
      added = true;
      if (selected.length >= TARGET_CHAINS) break;
    }
    if (!added) break;
  }

  if (selected.length < TARGET_CHAINS) {
    for (const candidate of candidates) {
      const key = candidateKey(candidate);
      if (selectedKeys.has(key)) continue;
      selected.push(candidate);
      selectedKeys.add(key);
      if (selected.length >= TARGET_CHAINS) break;
    }
  }

  return {
    chains: selected.slice(0, TARGET_CHAINS),
    maximalCount: Math.min(maximal.length, TARGET_CHAINS),
  };
}

function archivalNode(id, nodes, nodeMeta) {
  const meta = nodeMeta.get(id);
  return {
    id,
    mediaType: "text",
    payload: { text: normalizeText(nodes[id].t) },
    agentId: meta?.agentId ?? "",
    agentDisplayName: meta?.agentDisplayName ?? "",
    createdAt: meta?.createdAt ?? ARCHIVE_CREATED_AT,
  };
}

function toChainCandidate(candidate, rank, nodes, nodeMeta, chainMeta, topRank) {
  const key = candidate.nodeIds.join(",");
  const meta = chainMeta.get(key);
  const entries = candidate.nodeIds.map((nodeId, index) => ({
    position: index,
    node: archivalNode(nodeId, nodes, nodeMeta),
    prevEdge: index > 0 ? edgeSignal(candidate.edges[index - 1]) : null,
    nextEdge: index < candidate.edges.length ? edgeSignal(candidate.edges[index]) : null,
  }));

  return {
    nodes: entries,
    qualityScore: Number((candidateRank(candidate) / topRank).toFixed(6)),
    materialized: meta?.materialized ?? false,
    chainId: meta?.chainId ?? `best-${String(rank).padStart(3, "0")}`,
    totalScore: Number(candidateRank(candidate).toFixed(3)),
  };
}

async function main() {
  const [nodes, edges, samples] = await Promise.all([
    readJson("nodes.json"),
    readJson("edges.json"),
    readSamples(),
  ]);
  const { nodeMeta, chainMeta } = buildSampleMetadata(samples);
  const byParent = buildRankedEdges(nodes, edges);
  const { chains: candidates, maximalCount } = selectBestCandidates(collectCandidates(byParent));
  if (candidates.length < TARGET_CHAINS) {
    throw new Error(`Only found ${candidates.length} best chains; expected ${TARGET_CHAINS}.`);
  }

  const topRank = Math.max(1, candidateRank(candidates[0]));
  const chains = candidates.map((candidate, index) =>
    toChainCandidate(candidate, index + 1, nodes, nodeMeta, chainMeta, topRank),
  );

  await fs.writeFile(OUTPUT_FILE, `${JSON.stringify(chains)}\n`);
  const lengths = chains.reduce((acc, chain) => {
    acc[chain.nodes.length] = (acc[chain.nodes.length] ?? 0) + 1;
    return acc;
  }, {});
  console.log(`Generated ${chains.length} best chains from ${[...byParent.values()].flat().length} voted nonnegative edges.`);
  console.log(`Maximal distinct chains first: ${maximalCount}; filled with ranked voted subchains.`);
  console.log(`Length distribution: ${JSON.stringify(lengths)}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
