import { prisma } from "./plugins/db.js";

class UnionFind {
  private parent: Int32Array;
  private rank: Uint8Array;

  constructor(size: number) {
    this.parent = new Int32Array(size);
    this.rank = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
      this.parent[i] = i;
      this.rank[i] = 0;
    }
  }

  find(x: number): number {
    let root = x;
    while (this.parent[root] !== root) {
      root = this.parent[root];
    }
    while (this.parent[x] !== x) {
      const next = this.parent[x];
      this.parent[x] = root;
      x = next;
    }
    return root;
  }

  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return;

    const rankA = this.rank[ra];
    const rankB = this.rank[rb];
    if (rankA < rankB) {
      this.parent[ra] = rb;
      return;
    }
    if (rankA > rankB) {
      this.parent[rb] = ra;
      return;
    }
    this.parent[rb] = ra;
    this.rank[ra] += 1;
  }
}

type EdgeRow = { parentId: string; childId: string };

function summarize(
  ids: string[],
  edges: EdgeRow[],
): {
  nodeCount: number;
  edgeCount: number;
  componentCount: number;
  largestComponent: number;
  secondLargestComponent: number;
  isolatedNodes: number;
} {
  const idToIdx = new Map<string, number>();
  for (let i = 0; i < ids.length; i++) {
    idToIdx.set(ids[i], i);
  }

  const uf = new UnionFind(ids.length);
  const degree = new Uint32Array(ids.length);
  let usedEdges = 0;

  for (const edge of edges) {
    const a = idToIdx.get(edge.parentId);
    const b = idToIdx.get(edge.childId);
    if (a == null || b == null) continue;
    usedEdges += 1;
    uf.union(a, b);
    degree[a] += 1;
    degree[b] += 1;
  }

  const sizes = new Map<number, number>();
  for (let i = 0; i < ids.length; i++) {
    const root = uf.find(i);
    sizes.set(root, (sizes.get(root) ?? 0) + 1);
  }

  const sortedSizes = [...sizes.values()].sort((a, b) => b - a);
  let isolatedNodes = 0;
  for (let i = 0; i < degree.length; i++) {
    if (degree[i] === 0) isolatedNodes += 1;
  }

  return {
    nodeCount: ids.length,
    edgeCount: usedEdges,
    componentCount: sizes.size,
    largestComponent: sortedSizes[0] ?? 0,
    secondLargestComponent: sortedSizes[1] ?? 0,
    isolatedNodes,
  };
}

async function main(): Promise<void> {
  console.log("Fetching node ids...");
  const nodes = await prisma.node.findMany({
    select: { id: true, layoutX: true },
  });
  const allIds = nodes.map((n) => n.id);
  const positionedIdSet = new Set(
    nodes.filter((n) => n.layoutX != null).map((n) => n.id),
  );

  console.log("Fetching edges...");
  const edges = await prisma.edge.findMany({
    select: { parentId: true, childId: true },
  });

  const allSummary = summarize(allIds, edges);
  const positionedIds = allIds.filter((id) => positionedIdSet.has(id));
  const positionedSummary = summarize(positionedIds, edges);

  console.log(
    JSON.stringify(
      {
        allGraph: allSummary,
        positionedGraph: positionedSummary,
      },
      null,
      2,
    ),
  );

  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
