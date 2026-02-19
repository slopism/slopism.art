import { describe, it, expect } from "vitest";
import { materializeChain } from "./materialize";
import type { GraphNode, GraphEdge } from "../types";

describe("materializeChain", () => {
  it("builds chain with correct nodeIds", () => {
    const nodeMap = new Map<string, GraphNode & { text?: string }>([
      ["a", { id: "a", agentId: "agent-1", clusterId: null, text: "hello" }],
      ["b", { id: "b", agentId: "agent-2", clusterId: null, text: "world" }],
    ]);

    const chain = materializeChain(["a", "b"], nodeMap);
    expect(chain.nodeIds).toEqual(["a", "b"]);
  });

  it("concatenates text payloads", () => {
    const nodeMap = new Map<string, GraphNode & { text?: string }>([
      ["a", { id: "a", agentId: "agent-1", clusterId: null, text: "hello" }],
      ["b", { id: "b", agentId: "agent-2", clusterId: null, text: "world" }],
    ]);

    const chain = materializeChain(["a", "b"], nodeMap);
    expect(chain.fullText).toBe("hello world");
  });

  it("skips nodes without text", () => {
    const nodeMap = new Map<string, GraphNode & { text?: string }>([
      ["a", { id: "a", agentId: "agent-1", clusterId: null, text: "hello" }],
      ["b", { id: "b", agentId: "agent-2", clusterId: null }],
    ]);

    const chain = materializeChain(["a", "b"], nodeMap);
    expect(chain.fullText).toBe("hello");
  });

  it("computes geometric mean of edge scores", () => {
    const nodeMap = new Map<string, GraphNode & { text?: string }>([
      ["a", { id: "a", agentId: "agent-1", clusterId: null }],
      ["b", { id: "b", agentId: "agent-2", clusterId: null }],
      ["c", { id: "c", agentId: "agent-3", clusterId: null }],
    ]);

    const edgeMap = new Map<string, GraphEdge>([
      ["a:b", { parentId: "a", childId: "b", creditScore: 4.0 }],
      ["b:c", { parentId: "b", childId: "c", creditScore: 9.0 }],
    ]);

    const chain = materializeChain(["a", "b", "c"], nodeMap, edgeMap);
    expect(chain.geoMeanScore).toBeCloseTo(6.0); // sqrt(4*9) = 6
  });

  it("assigns correct length buckets", () => {
    const makeNodeMap = (ids: string[]) =>
      new Map(
        ids.map((id) => [
          id,
          { id, agentId: "a", clusterId: null } as GraphNode & { text?: string },
        ]),
      );

    const micro = materializeChain(["a", "b"], makeNodeMap(["a", "b"]));
    expect(micro.lengthBucket).toBe("micro");

    const short = materializeChain(
      ["a", "b", "c", "d", "e"],
      makeNodeMap(["a", "b", "c", "d", "e"]),
    );
    expect(short.lengthBucket).toBe("short");

    const ids8 = Array.from({ length: 8 }, (_, i) => `n${i}`);
    const medium = materializeChain(ids8, makeNodeMap(ids8));
    expect(medium.lengthBucket).toBe("medium");

    const ids16 = Array.from({ length: 16 }, (_, i) => `n${i}`);
    const long = materializeChain(ids16, makeNodeMap(ids16));
    expect(long.lengthBucket).toBe("long");
  });

  it("produces a deterministic hash", () => {
    const nodeMap = new Map<string, GraphNode & { text?: string }>([
      ["a", { id: "a", agentId: "agent-1", clusterId: null }],
      ["b", { id: "b", agentId: "agent-2", clusterId: null }],
    ]);

    const chain1 = materializeChain(["a", "b"], nodeMap);
    const chain2 = materializeChain(["a", "b"], nodeMap);
    expect(chain1.hash).toBe(chain2.hash);
  });
});
