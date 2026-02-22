import { prisma } from "@slopism/db";

type ChainSubstitutionCandidate = {
  id: string;
  anchorId: string;
  anchorIndex: number;
  x: number;
  y: number;
  z: number;
  kind: "strict" | "adjacent";
  score: number;
  text: string | null;
};

export type ChainSubstitutionOverlay = {
  chainNodes: Array<{
    id: string;
    index: number;
    x: number;
    y: number;
    z: number;
  }>;
  substitutions: ChainSubstitutionCandidate[];
};

const MAX_SUBSTITUTIONS_PER_ANCHOR = 14;
const MAX_SUBSTITUTIONS_TOTAL = 220;
const MAX_ADJACENT_EDGE_SCAN = 12_000;

export async function getChainOverlayFromNodeIds(
  nodeIds: string[],
): Promise<{
  positions: { x: number; y: number; z: number }[];
  nodeIds: string[];
} | null> {
  if (nodeIds.length < 2) return null;
  const nodes = await prisma.node.findMany({
    where: { id: { in: nodeIds }, layoutX: { not: null } },
    select: { id: true, layoutX: true, layoutY: true, layoutZ: true },
  });

  const posMap = new Map(
    nodes.map((n) => [n.id, { x: n.layoutX!, y: n.layoutY!, z: n.layoutZ! }]),
  );

  const orderedPositions: { x: number; y: number; z: number }[] = [];
  const validIds: string[] = [];
  for (const id of nodeIds) {
    const pos = posMap.get(id);
    if (!pos) continue;
    orderedPositions.push(pos);
    validIds.push(id);
  }

  if (orderedPositions.length < 2) return null;
  return { positions: orderedPositions, nodeIds: validIds };
}

export async function getChainSubstitutionsFromNodeIds(
  nodeIds: string[],
): Promise<ChainSubstitutionOverlay | null> {
  if (nodeIds.length < 2) return null;

  const chainRows = await prisma.node.findMany({
    where: {
      id: { in: nodeIds },
      layoutX: { not: null },
      layoutY: { not: null },
      layoutZ: { not: null },
    },
    select: {
      id: true,
      layoutX: true,
      layoutY: true,
      layoutZ: true,
    },
  });
  const chainPosMap = new Map(chainRows.map((row) => [row.id, row]));
  const chainNodes = nodeIds
    .map((id) => {
      const row = chainPosMap.get(id);
      if (!row) return null;
      return {
        id,
        index: 0,
        x: row.layoutX!,
        y: row.layoutY!,
        z: row.layoutZ!,
      };
    })
    .filter((node): node is {
      id: string;
      index: number;
      x: number;
      y: number;
      z: number;
    } => Boolean(node))
    .map((node, index) => ({ ...node, index }));
  if (chainNodes.length < 2) return null;

  const chainIds = chainNodes.map((node) => node.id);
  const chainSet = new Set(chainIds);
  const chainIndexById = new Map(chainNodes.map((node) => [node.id, node.index]));

  const candidateByAnchor = new Map<string, Map<string, {
    score: number;
    strict: boolean;
    adjacent: boolean;
    anchorIndex: number;
  }>>();

  const prevIds = new Set<string>();
  const nextIds = new Set<string>();
  for (let i = 1; i < chainNodes.length - 1; i++) {
    prevIds.add(chainNodes[i - 1].id);
    nextIds.add(chainNodes[i + 1].id);
  }

  const [edgesFromPrev, edgesToNext] = await Promise.all([
    prevIds.size > 0
      ? prisma.edge.findMany({
        where: {
          parentId: { in: [...prevIds] },
          childId: { notIn: chainIds },
        },
        select: { parentId: true, childId: true, creditScore: true },
      })
      : Promise.resolve([]),
    nextIds.size > 0
      ? prisma.edge.findMany({
        where: {
          childId: { in: [...nextIds] },
          parentId: { notIn: chainIds },
        },
        select: { parentId: true, childId: true, creditScore: true },
      })
      : Promise.resolve([]),
  ]);

  const childrenByParent = new Map<string, Map<string, number>>();
  for (const edge of edgesFromPrev) {
    let children = childrenByParent.get(edge.parentId);
    if (!children) {
      children = new Map<string, number>();
      childrenByParent.set(edge.parentId, children);
    }
    children.set(edge.childId, Math.max(children.get(edge.childId) ?? 0, edge.creditScore));
  }

  const parentsByChild = new Map<string, Map<string, number>>();
  for (const edge of edgesToNext) {
    let parents = parentsByChild.get(edge.childId);
    if (!parents) {
      parents = new Map<string, number>();
      parentsByChild.set(edge.childId, parents);
    }
    parents.set(edge.parentId, Math.max(parents.get(edge.parentId) ?? 0, edge.creditScore));
  }

  for (let i = 1; i < chainNodes.length - 1; i++) {
    const anchor = chainNodes[i];
    const prev = chainNodes[i - 1].id;
    const next = chainNodes[i + 1].id;
    const children = childrenByParent.get(prev);
    const parents = parentsByChild.get(next);
    if (!children || !parents) continue;

    const [primary, secondary] = children.size <= parents.size
      ? [children, parents]
      : [parents, children];

    for (const [candidateId, leftScore] of primary.entries()) {
      const rightScore = secondary.get(candidateId);
      if (rightScore === undefined || chainSet.has(candidateId)) continue;

      const score = 2 + Math.max(leftScore, 0) + Math.max(rightScore, 0);
      upsertAnchorCandidate(
        candidateByAnchor,
        anchor.id,
        anchor.index,
        candidateId,
        {
          score,
          strict: true,
          adjacent: false,
        },
      );
    }
  }

  const adjacentEdges = await prisma.edge.findMany({
    where: {
      OR: [
        { parentId: { in: chainIds }, childId: { notIn: chainIds } },
        { childId: { in: chainIds }, parentId: { notIn: chainIds } },
      ],
    },
    select: { parentId: true, childId: true, creditScore: true },
    orderBy: { creditScore: "desc" },
    take: MAX_ADJACENT_EDGE_SCAN,
  });

  for (const edge of adjacentEdges) {
    const fromChain = chainSet.has(edge.parentId);
    const toChain = chainSet.has(edge.childId);
    if (fromChain === toChain) continue;

    const anchorId = fromChain ? edge.parentId : edge.childId;
    const candidateId = fromChain ? edge.childId : edge.parentId;
    if (chainSet.has(candidateId)) continue;

    const anchorIndex = chainIndexById.get(anchorId);
    if (anchorIndex === undefined) continue;

    const score = 0.5 + Math.max(edge.creditScore, 0);
    upsertAnchorCandidate(
      candidateByAnchor,
      anchorId,
      anchorIndex,
      candidateId,
      {
        score,
        strict: false,
        adjacent: true,
      },
    );
  }

  const candidateIds = new Set<string>();
  for (const perAnchor of candidateByAnchor.values()) {
    for (const candidateId of perAnchor.keys()) {
      candidateIds.add(candidateId);
    }
  }
  if (candidateIds.size === 0) {
    return { chainNodes, substitutions: [] };
  }

  const candidateRows = await prisma.node.findMany({
    where: {
      id: { in: [...candidateIds] },
      layoutX: { not: null },
      layoutY: { not: null },
      layoutZ: { not: null },
    },
    select: {
      id: true,
      layoutX: true,
      layoutY: true,
      layoutZ: true,
      payload: true,
    },
  });
  const candidateMap = new Map(candidateRows.map((row) => [row.id, row]));

  const substitutions: ChainSubstitutionCandidate[] = [];
  for (const anchor of chainNodes) {
    const perAnchor = candidateByAnchor.get(anchor.id);
    if (!perAnchor) continue;

    const resolved: Array<{
      row: (typeof candidateRows)[number];
      meta: {
        score: number;
        strict: boolean;
        adjacent: boolean;
        anchorIndex: number;
      };
      candidateId: string;
    }> = [];
    for (const [candidateId, meta] of perAnchor.entries()) {
      const row = candidateMap.get(candidateId);
      if (!row) continue;
      resolved.push({ row, meta, candidateId });
    }

    const sorted = resolved
      .sort((a, b) => {
        if (a.meta.strict !== b.meta.strict) return a.meta.strict ? -1 : 1;
        return b.meta.score - a.meta.score;
      })
      .slice(0, MAX_SUBSTITUTIONS_PER_ANCHOR);

    for (const entry of sorted) {
      if (substitutions.length >= MAX_SUBSTITUTIONS_TOTAL) break;
      substitutions.push({
        id: entry.candidateId,
        anchorId: anchor.id,
        anchorIndex: entry.meta.anchorIndex,
        x: entry.row.layoutX ?? 0,
        y: entry.row.layoutY ?? 0,
        z: entry.row.layoutZ ?? 0,
        kind: entry.meta.strict ? "strict" : "adjacent",
        score: entry.meta.score,
        text: payloadToTextPreview(entry.row.payload),
      });
    }
  }

  return { chainNodes, substitutions };
}

function upsertAnchorCandidate(
  byAnchor: Map<string, Map<string, {
    score: number;
    strict: boolean;
    adjacent: boolean;
    anchorIndex: number;
  }>>,
  anchorId: string,
  anchorIndex: number,
  candidateId: string,
  patch: {
    score: number;
    strict: boolean;
    adjacent: boolean;
  },
): void {
  let perAnchor = byAnchor.get(anchorId);
  if (!perAnchor) {
    perAnchor = new Map();
    byAnchor.set(anchorId, perAnchor);
  }
  const current = perAnchor.get(candidateId);
  if (!current) {
    perAnchor.set(candidateId, {
      score: patch.score,
      strict: patch.strict,
      adjacent: patch.adjacent,
      anchorIndex,
    });
    return;
  }

  perAnchor.set(candidateId, {
    score: Math.max(current.score, patch.score),
    strict: current.strict || patch.strict,
    adjacent: current.adjacent || patch.adjacent,
    anchorIndex,
  });
}

function payloadToTextPreview(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  if (!("text" in payload)) return null;
  const text = (payload as { text?: unknown }).text;
  if (typeof text !== "string") return null;
  const compact = text.trim().replace(/\s+/g, " ");
  if (!compact) return null;
  if (compact.length <= 72) return compact;
  return `${compact.slice(0, 69)}...`;
}
