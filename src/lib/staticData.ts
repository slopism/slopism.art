"use client";

/**
 * Static data adapter — serves the frozen le-vin-nouveau dataset from /data/
 * with the exact response shapes the old /api/v1 endpoints produced.
 *
 * Frozen files:
 *   /data/nodes.json                {id: {t: string|null, x, y, z}}  (t capped at 640 chars)
 *   /data/edges.json                [{parentId, childId, creditScore, voteCount, netScore}]
 *   /data/best-chains.json          Curated top chains from voted nonnegative edges
 *   /data/octree/index.json         {rootId, cellIds}
 *   /data/octree/{id}.json          octree cell with ALL layers in data
 *   /data/sample-{mode}.json        Historical chain pools used only as metadata/archive
 *   /data/chain-substitutions.json  {"id1,id2,…|hops": ChainSubstitutionOverlay}
 */
import type { ChainCandidateResponse } from "./chainTypes";

export type {
  ChainCandidateNode,
  ChainCandidateResponse,
  EdgeSignal,
  EdgeSignalState,
  FeedMode,
} from "./chainTypes";

const COORD_MAX = 1e4;
const isSaneCoord = (v: number) => Number.isFinite(v) && Math.abs(v) < COORD_MAX;

// ---------------------------------------------------------------------------
// Frozen file loaders (memoized)
// ---------------------------------------------------------------------------

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Static data fetch failed: ${res.status} ${url}`);
  return res.json() as Promise<T>;
}

function memo<T>(loader: () => Promise<T>): () => Promise<T> {
  let promise: Promise<T> | null = null;
  return () => {
    if (!promise) {
      promise = loader().catch((e) => {
        promise = null; // allow retry after a failed load
        throw e;
      });
    }
    return promise;
  };
}

type FrozenNode = { t: string | null; x: number; y: number; z: number };
type FrozenEdge = {
  parentId: string;
  childId: string;
  creditScore: number;
  voteCount: number;
  netScore: number;
};
type OctreeIndex = { rootId: string; cellIds: string[] };

const loadNodes = memo(() => fetchJson<Record<string, FrozenNode>>("/data/nodes.json"));
const loadEdges = memo(() => fetchJson<FrozenEdge[]>("/data/edges.json"));
const loadBestChains = memo(() => fetchJson<ChainCandidateResponse[]>("/data/best-chains.json"));
const loadOctreeIndex = memo(() => fetchJson<OctreeIndex>("/data/octree/index.json"));
const loadSubstitutions = memo(() =>
  fetchJson<Record<string, unknown>>("/data/chain-substitutions.json"),
);

const octreeCells = new Map<string, Promise<OctreeApiResponse>>();
function loadOctreeCell(id: string): Promise<OctreeApiResponse> {
  let cell = octreeCells.get(id);
  if (!cell) {
    cell = fetchJson<OctreeApiResponse>(`/data/octree/${id}.json`);
    octreeCells.set(id, cell);
  }
  return cell;
}

// ---------------------------------------------------------------------------
// Sample feed — rotates through the curated best-chain archive client-side
// ---------------------------------------------------------------------------

const BEST_CHAIN_CURSOR_KEY = "slop_best_chain_cursor";

function readCounter(key: string): number {
  if (typeof localStorage === "undefined") return 0;
  const raw = localStorage.getItem(key);
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

function writeCounter(key: string, value: number) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(key, String(value));
}

export async function getSampleChain(_mode?: string): Promise<ChainCandidateResponse> {
  const pool = await loadBestChains();
  if (pool.length === 0) throw new Error("Empty frozen best-chain archive.");
  const index = readCounter(BEST_CHAIN_CURSOR_KEY) % pool.length;
  writeCounter(BEST_CHAIN_CURSOR_KEY, index + 1);
  return pool[index]!;
}

// ---------------------------------------------------------------------------
// Octree — mirrors GET /api/v1/graph/tree[/{id}]
// ---------------------------------------------------------------------------

export type OctreeApiResponse = {
  id: string;
  level: number;
  bounds: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number };
  geometricError: number;
  centroid: { x: number; y: number; z: number };
  spread: number;
  nodeCount: number;
  activity: number;
  childIds: string[];
  layers?: string[];
  data: unknown;
};

function filterLayers(cell: OctreeApiResponse, layers: string[]): OctreeApiResponse {
  const data = (typeof cell.data === "object" && cell.data !== null ? cell.data : {}) as Record<
    string,
    unknown
  >;
  const filtered: Record<string, unknown> = {};
  for (const layer of layers) {
    if (layer in data) filtered[layer] = data[layer];
  }
  return { ...cell, layers, data: filtered };
}

export async function getOctreeRoot(layers: string[]): Promise<OctreeApiResponse> {
  const { rootId } = await loadOctreeIndex();
  return filterLayers(await loadOctreeCell(rootId), layers);
}

export async function getOctreeCell(id: string, layers: string[]): Promise<OctreeApiResponse> {
  return filterLayers(await loadOctreeCell(id), layers);
}

// ---------------------------------------------------------------------------
// Node texts / labels — mirrors GET /api/v1/graph/nodes/{text,labels}
// ---------------------------------------------------------------------------

export type NodeTextLabel = { id: string; text: string; x: number; y: number; z: number };

function toSnippet(text: string | null): string {
  if (!text) return "[non-text node]";
  if (text.length <= 100) return text;
  return `${text.slice(0, 97)}...`;
}

function toFull(text: string | null): string {
  // Frozen text is already capped at 640 chars (the service's "full" cap).
  return text ?? "[non-text node]";
}

export async function getNodeTexts(
  ids: string[],
  mode: "snippet" | "full" = "snippet",
): Promise<{ labels: NodeTextLabel[] }> {
  const nodes = await loadNodes();
  const labels: NodeTextLabel[] = [];
  for (const id of ids) {
    const n = nodes[id];
    if (!n || !isSaneCoord(n.x) || !isSaneCoord(n.y) || !isSaneCoord(n.z)) continue;
    labels.push({
      id,
      text: mode === "full" ? toFull(n.t) : toSnippet(n.t),
      x: n.x,
      y: n.y,
      z: n.z,
    });
  }
  return { labels };
}

export async function getPointLabels(ids: string[]): Promise<{ labels: NodeTextLabel[] }> {
  return getNodeTexts(ids, "snippet");
}

// ---------------------------------------------------------------------------
// Chain overlay — mirrors GET /api/v1/graph/chain-overlay
// ---------------------------------------------------------------------------

export async function getChainOverlay(
  nodeIds: string[],
): Promise<{ positions: { x: number; y: number; z: number }[]; nodeIds: string[] } | null> {
  if (nodeIds.length < 2) return null;
  const nodes = await loadNodes();
  const positions: { x: number; y: number; z: number }[] = [];
  const validIds: string[] = [];
  for (const id of nodeIds) {
    const n = nodes[id];
    if (!n || !isSaneCoord(n.x) || !isSaneCoord(n.y) || !isSaneCoord(n.z)) continue;
    positions.push({ x: n.x, y: n.y, z: n.z });
    validIds.push(id);
  }
  if (positions.length < 2) return null;
  return { positions, nodeIds: validIds };
}

// ---------------------------------------------------------------------------
// Chain substitutions — precomputed per frozen pool chain
// ---------------------------------------------------------------------------

export async function getChainSubstitutions<T>(nodeIds: string[], hops: number): Promise<T> {
  const subs = await loadSubstitutions();
  const clamped = Math.max(1, Math.min(3, Math.round(hops)));
  const key = `${nodeIds.join(",")}|${clamped}`;
  const hit = subs[key];
  if (hit) return hit as T;
  // Chains outside the frozen pools have no precomputed substitutions.
  return { chainNodes: [], substitutions: [] } as T;
}

// ---------------------------------------------------------------------------
// Section edges — mirrors POST /api/v1/graph/edges
// ---------------------------------------------------------------------------

export type SectionEdgeResponse = { sourceId: string; targetId: string; creditScore: number };

export async function getEdgesBetween(nodeIds: string[]): Promise<SectionEdgeResponse[]> {
  if (nodeIds.length === 0) return [];
  const edges = await loadEdges();
  const idSet = new Set(nodeIds);
  const result: SectionEdgeResponse[] = [];
  for (const e of edges) {
    if (idSet.has(e.parentId) && idSet.has(e.childId)) {
      result.push({ sourceId: e.parentId, targetId: e.childId, creditScore: e.creditScore });
    }
  }
  return result;
}
