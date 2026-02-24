import { prisma } from "@slopism/db";

const COORD_MAX = 1e4;

function isSaneCoord(v: number): boolean {
  return Number.isFinite(v) && Math.abs(v) < COORD_MAX;
}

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
    nodes
      .filter((n) => isSaneCoord(n.layoutX!) && isSaneCoord(n.layoutY!) && isSaneCoord(n.layoutZ!))
      .map((n) => [n.id, { x: n.layoutX!, y: n.layoutY!, z: n.layoutZ! }]),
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
  maxHops = 1,
): Promise<ChainSubstitutionOverlay | null> {
  if (nodeIds.length < 2) return null;
  const hopDepth = Math.min(3, Math.max(1, Math.round(maxHops)));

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
      const x = row.layoutX!;
      const y = row.layoutY!;
      const z = row.layoutZ!;
      if (!isSaneCoord(x) || !isSaneCoord(y) || !isSaneCoord(z)) return null;
      return { id, index: 0, x, y, z };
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

  let frontier = new Set(chainIds);
  const visited = new Set(chainIds);
  for (let hop = 1; hop <= hopDepth; hop++) {
    if (frontier.size === 0) break;
    const frontierIds = [...frontier];
    const adjacentEdges = await prisma.edge.findMany({
      where: {
        OR: [
          { parentId: { in: frontierIds } },
          { childId: { in: frontierIds } },
        ],
      },
      select: { parentId: true, childId: true, creditScore: true },
    });

    const nextFrontier = new Set<string>();
    for (const edge of adjacentEdges) {
      if (frontier.has(edge.parentId) && !chainSet.has(edge.childId)) {
        const score = (hop === 1 ? 0.5 : 0.25) + Math.max(edge.creditScore, 0) / hop;
        upsertAnchorCandidate(
          candidateByAnchor,
          edge.parentId,
          chainIndexById.get(edge.parentId) ?? -1,
          edge.childId,
          {
            score,
            strict: false,
            adjacent: true,
          },
        );
        if (!visited.has(edge.childId)) nextFrontier.add(edge.childId);
      }
      if (frontier.has(edge.childId) && !chainSet.has(edge.parentId)) {
        const score = (hop === 1 ? 0.5 : 0.25) + Math.max(edge.creditScore, 0) / hop;
        upsertAnchorCandidate(
          candidateByAnchor,
          edge.childId,
          chainIndexById.get(edge.childId) ?? -1,
          edge.parentId,
          {
            score,
            strict: false,
            adjacent: true,
          },
        );
        if (!visited.has(edge.parentId)) nextFrontier.add(edge.parentId);
      }
    }

    for (const nextId of nextFrontier) visited.add(nextId);
    frontier = nextFrontier;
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
  const orderedAnchorIds = Array.from(candidateByAnchor.keys()).sort((a, b) => {
    const ai = chainIndexById.get(a);
    const bi = chainIndexById.get(b);
    if (ai !== undefined && bi !== undefined) return ai - bi;
    if (ai !== undefined) return -1;
    if (bi !== undefined) return 1;
    return a.localeCompare(b);
  });

  for (const anchorId of orderedAnchorIds) {
    const perAnchor = candidateByAnchor.get(anchorId);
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

    const sorted = resolved.sort((a, b) => {
      if (a.meta.strict !== b.meta.strict) return a.meta.strict ? -1 : 1;
      return b.meta.score - a.meta.score;
    });

    for (const entry of sorted) {
      const sx = entry.row.layoutX ?? 0;
      const sy = entry.row.layoutY ?? 0;
      const sz = entry.row.layoutZ ?? 0;
      if (!isSaneCoord(sx) || !isSaneCoord(sy) || !isSaneCoord(sz)) continue;
      substitutions.push({
        id: entry.candidateId,
        anchorId,
        anchorIndex: entry.meta.anchorIndex,
        x: sx,
        y: sy,
        z: sz,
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
