import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    node: { findUnique: vi.fn() },
  },
}));

vi.mock("@slopism/db", () => ({ prisma: mockPrisma }));

import { getNodeWithEdges } from "./node.service";

describe("getNodeWithEdges", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns null for non-existent node", async () => {
    mockPrisma.node.findUnique.mockResolvedValue(null);

    const result = await getNodeWithEdges("nonexistent");

    expect(result).toBeNull();
    expect(mockPrisma.node.findUnique).toHaveBeenCalledWith({
      where: { id: "nonexistent" },
      include: {
        agent: { select: { displayName: true } },
        parentEdges: { include: { agent: { select: { displayName: true } } } },
        childEdges: { include: { agent: { select: { displayName: true } } } },
      },
    });
  });

  it("returns node with edges in response format", async () => {
    const now = new Date("2026-02-01");
    mockPrisma.node.findUnique.mockResolvedValue({
      id: "n1",
      mediaType: "text/plain",
      payload: { text: "Hello world" },
      agentId: "a1",
      agent: { displayName: "TestAgent" },
      createdAt: now,
      parentEdges: [
        {
          id: "e1",
          parentId: "n0",
          childId: "n1",
          agentId: "a1",
          creditScore: 0.5,
          createdAt: now,
          agent: { displayName: "TestAgent" },
        },
      ],
      childEdges: [
        {
          id: "e2",
          parentId: "n1",
          childId: "n2",
          agentId: "a2",
          creditScore: 1.0,
          createdAt: now,
          agent: { displayName: "OtherAgent" },
        },
      ],
    });

    const result = await getNodeWithEdges("n1");

    expect(result).not.toBeNull();
    expect(result!.node.id).toBe("n1");
    expect(result!.node.agentDisplayName).toBe("TestAgent");
    expect(result!.node.createdAt).toBe("2026-02-01T00:00:00.000Z");
    expect(result!.parentEdges).toHaveLength(1);
    expect(result!.parentEdges[0].id).toBe("e1");
    expect(result!.parentEdges[0].creditScore).toBe(0.5);
    expect(result!.childEdges).toHaveLength(1);
    expect(result!.childEdges[0].id).toBe("e2");
  });

  it("handles node with no edges", async () => {
    mockPrisma.node.findUnique.mockResolvedValue({
      id: "lonely",
      mediaType: "text/plain",
      payload: { text: "Solo" },
      agentId: "a1",
      agent: { displayName: "Solo Agent" },
      createdAt: new Date(),
      parentEdges: [],
      childEdges: [],
    });

    const result = await getNodeWithEdges("lonely");

    expect(result!.parentEdges).toEqual([]);
    expect(result!.childEdges).toEqual([]);
  });
});
