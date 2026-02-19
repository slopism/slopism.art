import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetNodeWithEdges = vi.fn();

vi.mock("@/services/node.service", () => ({
  getNodeWithEdges: (...args: unknown[]) => mockGetNodeWithEdges(...args),
}));

import { GET } from "./route";

describe("GET /api/v1/graph/node/:id", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 404 when node not found", async () => {
    mockGetNodeWithEdges.mockResolvedValue(null);

    const res = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: "missing" }),
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe("NOT_FOUND");
  });

  it("returns node with edges when found", async () => {
    const data = {
      node: { id: "n1", mediaType: "text/plain" },
      parentEdges: [],
      childEdges: [{ id: "e1" }],
    };
    mockGetNodeWithEdges.mockResolvedValue(data);

    const res = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: "n1" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.node.id).toBe("n1");
    expect(body.childEdges).toHaveLength(1);
    expect(mockGetNodeWithEdges).toHaveBeenCalledWith("n1");
  });
});
