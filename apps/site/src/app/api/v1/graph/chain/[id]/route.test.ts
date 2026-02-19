import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetChain = vi.fn();

vi.mock("@/services/chain.service", () => ({
  getChain: (...args: unknown[]) => mockGetChain(...args),
}));

import { GET } from "./route";

describe("GET /api/v1/graph/chain/:id", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 404 when chain not found", async () => {
    mockGetChain.mockResolvedValue(null);

    const res = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: "nonexistent" }),
    });

    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.code).toBe("NOT_FOUND");
  });

  it("returns chain data when found", async () => {
    const chain = {
      id: "ch1",
      hash: "abc",
      totalScore: 5,
      nodes: [],
    };
    mockGetChain.mockResolvedValue(chain);

    const res = await GET(new Request("http://localhost"), {
      params: Promise.resolve({ id: "ch1" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe("ch1");
    expect(mockGetChain).toHaveBeenCalledWith("ch1");
  });
});
