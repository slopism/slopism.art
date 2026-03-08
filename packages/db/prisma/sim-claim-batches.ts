import { chooseQuery, type SimAgentProfile, type SimWriteAction } from "./sim-agent-model";
import { pickWeightedItem } from "./sim-support";
import type {
  ClaimBatch,
  GraphNodeState,
  GraphState,
  GrowConfig,
  RecentContext,
  WritePlan,
} from "./sim-grow-lib";

const SEARCH_BATCH_SIZE = 5;
const MIN_SPLICE_NODES = 120;
const FULL_SPLICE_WEIGHT_NODES = 5_000;

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-zA-ZÀ-ÿ]+/)
    .filter((token) => token.length >= 3);
}

function pickWithoutReplacement<T>(
  items: T[],
  count: number,
  weightFor: (item: T, index: number) => number,
  rng: () => number,
): T[] {
  const pool = [...items];
  const picked: T[] = [];

  while (pool.length > 0 && picked.length < count) {
    const choice = pickWeightedItem(pool, weightFor, rng);
    picked.push(choice);
    pool.splice(pool.indexOf(choice), 1);
  }

  return picked;
}

function buildSearchBatch(
  state: GraphState,
  writer: SimAgentProfile,
  _recent: RecentContext,
  query: string,
  cfg: GrowConfig,
  rng: () => number,
): ClaimBatch {
  const queryLower = query.trim().toLowerCase();
  if (!queryLower) return { mode: "search", query: null, nodes: [] };

  const matches = [...state.orderedNodes]
    .reverse()
    .filter((node) => node.agentId !== writer.id && node.textLower.includes(queryLower))
    .slice(0, cfg.searchPool);

  const nodes = pickWithoutReplacement(
    matches,
    Math.min(cfg.batchSize, SEARCH_BATCH_SIZE),
    (_node, index) => 1 + (matches.length - index) * 0.35 + rng() * 0.02,
    rng,
  );

  return { mode: "search", query: queryLower, nodes };
}

function buildLocalBatch(
  state: GraphState,
  writer: SimAgentProfile,
  recent: RecentContext,
  cfg: GrowConfig,
  rng: () => number,
): ClaimBatch {
  const localIds = expandLocalCandidateIds(state, recent);
  const candidates = [...localIds]
    .map((id) => state.nodesById.get(id))
    .filter((node): node is GraphNodeState => Boolean(node) && node.agentId !== writer.id);

  const nodes = pickWithoutReplacement(
    candidates,
    Math.min(cfg.batchSize, SEARCH_BATCH_SIZE),
    (_node, index) => 1 + (candidates.length - index) * 0.2,
    rng,
  );

  return { mode: "search", query: null, nodes };
}

function buildRandomBatch(
  state: GraphState,
  writerId: string,
  cfg: GrowConfig,
  rng: () => number,
): ClaimBatch {
  const candidates = state.orderedNodes.filter((node) => node.agentId !== writerId);
  const nodes = pickWithoutReplacement(
    candidates,
    Math.min(cfg.batchSize, SEARCH_BATCH_SIZE),
    () => 1,
    rng,
  );
  return { mode: "random", query: null, nodes };
}

function buildPrimaryBatch(
  state: GraphState,
  writer: SimAgentProfile,
  recent: RecentContext,
  cfg: GrowConfig,
  rng: () => number,
): ClaimBatch {
  const query = chooseQuery(writer, recent.texts, rng);
  const preferLocal = recent.texts.length > 0 && rng() < localThreadBias(writer, state.orderedNodes.length);
  const preferSearch = rng() < earlySearchBias(writer.searchBias, state.orderedNodes.length);

  if (preferLocal) {
    const local = buildLocalBatch(state, writer, recent, cfg, rng);
    if (local.nodes.length > 0) return local;
  }

  if (preferSearch) {
    const search = buildSearchBatch(state, writer, recent, query, cfg, rng);
    if (search.nodes.length > 0) return search;
  }

  const random = buildRandomBatch(state, writer.id, cfg, rng);
  if (random.nodes.length > 0) return random;

  return buildSearchBatch(state, writer, recent, query, cfg, rng);
}

function buildSecondaryBatch(
  state: GraphState,
  writer: SimAgentProfile,
  recent: RecentContext,
  primary: ClaimBatch,
  cfg: GrowConfig,
  rng: () => number,
): ClaimBatch {
  const query = chooseQuery(writer, recent.texts, rng);
  const preferRandom = rng() < secondaryRandomBiasForStage(
    writer.secondaryRandomBias,
    state.orderedNodes.length,
  );
  const alternateQuery = query === primary.query ? writer.queryTerms[0] ?? query : query;

  if (preferRandom) {
    const random = buildRandomBatch(state, writer.id, cfg, rng);
    if (random.nodes.length > 0) return random;
  }

  const search = buildSearchBatch(state, writer, recent, alternateQuery, cfg, rng);
  if (search.nodes.length > 0) return search;

  return buildRandomBatch(state, writer.id, cfg, rng);
}

function chooseAction(
  writer: SimAgentProfile,
  canSplice: boolean,
  primary: ClaimBatch,
  nodeCount: number,
  rng: () => number,
): SimWriteAction {
  const actions: SimWriteAction[] = ["append", "prepend", ...(canSplice ? (["splice"] as const) : [])];
  const spliceUnlock = spliceUnlockForNodeCount(nodeCount);
  return pickWeightedItem(
    actions,
    (action) => {
      let weight = writer.actionWeights[action];
      if (action !== "splice" && primary.mode === "search") {
        weight *= 1 + writer.localBias * 0.2;
      }
      if (action === "splice" && primary.mode === "random") {
        weight *= 1 + writer.secondaryRandomBias * 0.3;
      }
      if (action === "splice") {
        weight *= Math.max(0.01, 0.3 * spliceUnlock);
      } else {
        weight *= 1.15 + (1 - spliceUnlock) * 1.1;
      }
      return weight;
    },
    rng,
  );
}

function textOverlap(left: string, right: string): number {
  const leftTokens = new Set(tokenize(left));
  const rightTokens = new Set(tokenize(right));
  if (leftTokens.size === 0 || rightTokens.size === 0) return 0;

  let shared = 0;
  for (const token of leftTokens) {
    if (rightTokens.has(token)) shared += 1;
  }
  return shared / Math.max(leftTokens.size, rightTokens.size);
}

function claimWeight(
  node: GraphNodeState,
  writer: SimAgentProfile,
  recent: RecentContext,
  query: string | null,
  anchor: GraphNodeState | null,
  rng: () => number,
): number {
  const motifMatches = writer.motifs.filter((term) => node.textLower.includes(term)).length;
  const queryMatch = query && node.textLower.includes(query) ? 1 : 0;
  const locality = recent.neighborhoodIds.has(node.id) ? 1 + writer.localBias * 1.6 : 1;
  const novelty = recent.nodeIds.has(node.id)
    ? Math.max(0.3, 1 - writer.noveltyBias * 0.7)
    : 1 + writer.noveltyBias * 0.35;
  const freshness = 0.8 + (node.sequence + 1) / Math.max(1, recent.neighborhoodIds.size + 10);
  const anchorDistance = anchor
    ? 1 + Math.min(Math.abs(anchor.sequence - node.sequence) / 30, 1.2) * (0.5 + writer.loopBias)
    : 1;

  return (
    (1 + motifMatches * 0.6 + queryMatch * 0.75)
    * locality
    * novelty
    * freshness
    * anchorDistance
    * (1 + rng() * writer.noise * 0.35)
  );
}

function chooseClaim(
  batch: ClaimBatch,
  writer: SimAgentProfile,
  recent: RecentContext,
  rng: () => number,
  options: {
    anchor?: GraphNodeState | null;
    excludeIds?: Set<string>;
    requireDifferentAgentFrom?: GraphNodeState | null;
  } = {},
): GraphNodeState | null {
  const candidates = batch.nodes.filter((node) => {
    if (options.excludeIds?.has(node.id)) return false;
    if (
      options.requireDifferentAgentFrom
      && node.agentId === options.requireDifferentAgentFrom.agentId
    ) {
      return false;
    }
    return true;
  });

  if (candidates.length === 0) return null;

  return pickWeightedItem(
    candidates,
    (node) => {
      const base = claimWeight(node, writer, recent, batch.query, options.anchor ?? null, rng);
      if (!options.anchor) return base;

      const adjacent = node.childIds.includes(options.anchor.id)
        || node.parentIds.includes(options.anchor.id);
      const bridgePenalty = adjacent ? 0.6 : 1;
      const dissimilarity = 1 + (1 - textOverlap(node.text, options.anchor.text)) * 0.7;
      return base * bridgePenalty * dissimilarity;
    },
    rng,
  );
}

export function choosePlan(
  state: GraphState,
  writer: SimAgentProfile,
  recent: RecentContext,
  cfg: GrowConfig,
  rng: () => number,
): WritePlan | null {
  const primary = buildPrimaryBatch(state, writer, recent, cfg, rng);
  if (primary.nodes.length === 0) return null;

  const action = chooseAction(
    writer,
    state.orderedNodes.length >= MIN_SPLICE_NODES,
    primary,
    state.orderedNodes.length,
    rng,
  );
  if (action === "append") {
    const parent = chooseClaim(primary, writer, recent, rng);
    return parent ? { writer, action, parent, child: null, primary, secondary: null } : null;
  }

  if (action === "prepend") {
    const child = chooseClaim(primary, writer, recent, rng);
    return child ? { writer, action, parent: null, child, primary, secondary: null } : null;
  }

  const parent = chooseClaim(primary, writer, recent, rng);
  if (!parent) return null;

  const secondary = buildSecondaryBatch(state, writer, recent, primary, cfg, rng);
  const child = chooseClaim(secondary, writer, recent, rng, {
    anchor: parent,
    excludeIds: new Set([parent.id]),
    requireDifferentAgentFrom: parent,
  });

  if (!child) {
    return { writer, action: "append", parent, child: null, primary, secondary };
  }

  return { writer, action: "splice", parent, child, primary, secondary };
}

function expandLocalCandidateIds(
  state: GraphState,
  recent: RecentContext,
): Set<string> {
  const localIds = new Set<string>(recent.neighborhoodIds);
  for (const id of recent.neighborhoodIds) {
    const node = state.nodesById.get(id);
    if (!node) continue;
    for (const parentId of node.parentIds) localIds.add(parentId);
    for (const childId of node.childIds) localIds.add(childId);
  }
  return localIds;
}

function spliceUnlockForNodeCount(nodeCount: number): number {
  if (nodeCount < MIN_SPLICE_NODES) return 0;
  return Math.min(
    1,
    (nodeCount - MIN_SPLICE_NODES) / Math.max(1, FULL_SPLICE_WEIGHT_NODES - MIN_SPLICE_NODES),
  );
}

function earlySearchBias(baseBias: number, nodeCount: number): number {
  if (nodeCount < MIN_SPLICE_NODES) return Math.min(0.97, baseBias + 0.2);
  if (nodeCount < FULL_SPLICE_WEIGHT_NODES) return Math.min(0.95, baseBias + 0.08);
  return baseBias;
}

function secondaryRandomBiasForStage(baseBias: number, nodeCount: number): number {
  if (nodeCount < MIN_SPLICE_NODES) return Math.max(0.05, baseBias * 0.25);
  if (nodeCount < FULL_SPLICE_WEIGHT_NODES) return Math.max(0.08, baseBias * 0.55);
  return Math.max(0.1, baseBias * 0.75);
}

function localThreadBias(writer: SimAgentProfile, nodeCount: number): number {
  if (nodeCount < MIN_SPLICE_NODES) return Math.min(0.98, 0.45 + writer.patience * 0.6);
  if (nodeCount < FULL_SPLICE_WEIGHT_NODES) return Math.min(0.95, 0.35 + writer.patience * 0.45);
  return Math.min(0.9, 0.22 + writer.patience * 0.35);
}
