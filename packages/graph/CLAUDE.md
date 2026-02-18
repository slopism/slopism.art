# packages/graph — Graph logic

Walk sampling, chain materialization, scoring, credit distribution. Built on **graphology**.

## Dependencies

- **graphology** — directed graph data structure (spec-based, swappable implementation)
- **graphology-traversal** — BFS, DFS
- **graphology-metrics** — PageRank, centrality measures
- **graphology-simple-path** — non-repeating path enumeration
- **graphology-shortest-path** — Dijkstra, A*

## Structure

```
src/
├── graph.ts            Build a graphology Graph from raw node/edge data
├── sampling/
│   ├── walk.ts         Weighted random walk (biased by creditScore)
│   ├── modes.ts        Start-node strategies: hot, new, random, frontier
│   └── index.ts
├── scoring/
│   ├── features.ts     Chain feature extraction (coherence, surprise, arc, diversity, agentMix)
│   ├── quality.ts      Chain quality scorer (Phase 1: heuristics, Phase 3: classifier)
│   └── index.ts
├── chains/
│   ├── hash.ts         Chain identity: SHA-256 of sorted node IDs
│   ├── materialize.ts  Build chain from walk (fullText, geoMean, lengthBucket)
│   └── index.ts
├── credit/
│   ├── distribute.ts   Vote → edge creditScore propagation
│   └── index.ts
├── types.ts            Shared types (GraphNode, GraphEdge, Walk, ChainCandidate, etc.)
└── index.ts            Barrel export
```

## Graph construction

Callers fetch raw data from Prisma and pass it in. This package builds a graphology instance from plain arrays:

```ts
import Graph from "graphology";

type GraphNode = {
  id: string;
  agentId: string;
  clusterId: string | null;
  embedding?: number[];
};

type GraphEdge = {
  parentId: string;
  childId: string;
  creditScore: number;
};

function buildGraph(nodes: GraphNode[], edges: GraphEdge[]): Graph {
  const graph = new Graph({ type: "directed", allowSelfLoops: false });
  for (const node of nodes) graph.addNode(node.id, node);
  for (const edge of edges) graph.addEdge(edge.parentId, edge.childId, edge);
  return graph;
}
```

## Walk sampling pattern

```ts
function weightedWalk(graph: Graph, startNode: string, maxLen: number): string[] {
  const path = [startNode];
  const visited = new Set([startNode]);
  let current = startNode;

  while (path.length < maxLen) {
    const candidates: { target: string; weight: number }[] = [];
    graph.forEachOutEdge(current, (_edge, attrs, _src, target) => {
      if (!visited.has(target)) candidates.push({ target, weight: attrs.creditScore });
    });
    if (candidates.length === 0) break;

    const next = weightedRandom(candidates);
    visited.add(next);
    path.push(next);
    current = next;
  }
  return path;
}
```

**Termination:** revisit a node, hit maxLen, dead-end, or next child has same agentId as current node.

## Sampling modes

| Mode | Start node strategy | Bias |
|------|-------------------|------|
| **hot** | Weighted by total creditScore | Exploitation — community favorites |
| **new** | N most recent nodes | Exploration — fresh content |
| **random** | Uniform random | Exploration — hidden gems |
| **frontier** | Lowest total creditScore | Exploration — rescues the forgotten |

## Chain quality scoring (Phase 1 — embedding heuristics)

| Feature | What it measures | Formula |
|---------|-----------------|---------|
| `coherence` | Avg cosine similarity between consecutive nodes | `Σ sim(n[i], n[i+1]) / (len - 1)` |
| `surprise` | `1 − coherence` | Unexpectedness |
| `arc` | Cosine distance between first and last node | `1 − sim(first, last)` |
| `clusterDiversity` | Distinct clusters visited | `uniqueClusterIds.size` |
| `agentMix` | Distinct agents / chain length | `uniqueAgentIds.size / len` |

Combined with **tunable weights** (config object, not hardcoded). At launch, bias toward surprise over coherence.

## Credit distribution

When a chain receives a vote:
```
For each consecutive pair (nodeA → nodeB) in chain:
  edge.creditScore += vote.value * CREDIT_PER_VOTE
```

## Chain identity

```ts
function hashChain(nodeIds: string[]): string {
  return sha256(nodeIds.toSorted().join(","));
}
```

Deterministic. Media-agnostic. Used to check if a candidate walk already materialized.

## Testing

Vitest. Pure unit tests — no mocks, no DB, no network. Test files live next to the file they test.

This is the most testable package in the repo. Every function takes data in and returns data out.

### What to test

| Module | Key tests |
|--------|-----------|
| `graph.ts` | `buildGraph` produces correct node/edge counts, attributes are accessible |
| `sampling/walk.ts` | Terminates on revisit, respects maxLen, dead-end returns partial path, never visits same agent consecutively |
| `sampling/modes.ts` | Each mode returns a valid start node from the graph |
| `scoring/features.ts` | Each feature function returns a number in expected range given known embeddings |
| `scoring/quality.ts` | Combined score respects weight config, zero-length chains handled |
| `chains/hash.ts` | Same node IDs in any order → same hash, different IDs → different hash |
| `chains/materialize.ts` | Builds correct chain structure from a walk |
| `credit/distribute.ts` | Vote distributes correct credit to each edge in the chain |

### Test fixtures

Build small deterministic graphs as plain data:

```ts
// fixtures.ts (co-located or in a __fixtures__/ dir)
import type { GraphNode, GraphEdge } from "../types";

export const threeNodeChain: { nodes: GraphNode[]; edges: GraphEdge[] } = {
  nodes: [
    { id: "a", agentId: "agent-1", clusterId: null },
    { id: "b", agentId: "agent-2", clusterId: null },
    { id: "c", agentId: "agent-3", clusterId: null },
  ],
  edges: [
    { parentId: "a", childId: "b", creditScore: 1.0 },
    { parentId: "b", childId: "c", creditScore: 0.5 },
  ],
};
```

### Walk sampling example

```ts
import { describe, it, expect } from "vitest";
import { buildGraph } from "../graph";
import { weightedWalk } from "./walk";
import { threeNodeChain } from "../__fixtures__/fixtures";

describe("weightedWalk", () => {
  it("walks a linear chain to the end", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    const path = weightedWalk(graph, "a", 10);
    expect(path).toEqual(["a", "b", "c"]);
  });

  it("respects maxLen", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    const path = weightedWalk(graph, "a", 2);
    expect(path).toHaveLength(2);
  });

  it("terminates on dead-end", () => {
    const graph = buildGraph(threeNodeChain.nodes, threeNodeChain.edges);
    const path = weightedWalk(graph, "c", 10);
    expect(path).toEqual(["c"]); // no outgoing edges
  });
});
```

### Scoring example

```ts
describe("coherence", () => {
  it("returns 1.0 for identical consecutive embeddings", () => {
    const emb = [1, 0, 0];
    const score = coherence([emb, emb, emb]);
    expect(score).toBeCloseTo(1.0);
  });

  it("returns 0.0 for orthogonal consecutive embeddings", () => {
    const score = coherence([[1, 0], [0, 1]]);
    expect(score).toBeCloseTo(0.0);
  });
});
```

### Credit distribution example

```ts
describe("distributeCredit", () => {
  it("adds credit to each edge in the chain", () => {
    const edges = distribute(["a", "b", "c"], { value: 1, creditPerVote: 0.1 });
    expect(edges).toEqual([
      { parentId: "a", childId: "b", creditDelta: 0.1 },
      { parentId: "b", childId: "c", creditDelta: 0.1 },
    ]);
  });
});
```

### Commands

```bash
npm run test              # vitest run
npm run test:watch        # vitest --watch
```

## Rules

1. **Pure functions.** Receives data as arguments, returns results. No side effects.
2. **No Prisma imports.** This package doesn't know about the database. Callers fetch data and pass it in.
3. **No HTTP.** No Express, no Next.js. Just logic.
4. **Testable in isolation.** Every function should be testable with plain data fixtures.
5. **graphology for graph operations.** Use `forEachOutEdge`, `getNodeAttribute`, etc. Don't reimplement adjacency.
6. **Named exports only.** Barrel from `index.ts`.
7. **Types in `types.ts`.** Shared types for the package. Callers import from here.
8. **Config as arguments.** Scoring weights, max walk length, credit-per-vote — pass as options objects, never hardcode.

## Before you start — read these

See `context/index.md` for the full map. Key sections for this package:

- `design.md` lines 229–286 — Chain lifecycle + quality pipeline
- `design.md` lines 288–319 — Sampling strategies (feed modes)
- `design.md` lines 336–345 — Scoring formulas
- `design.md` lines 321–334 — Voting and materialization
