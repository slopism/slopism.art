import { describe, it, expect, vi, beforeEach } from "vitest";

const mockVoteOnChain = vi.fn();

vi.mock("@/services/chain.service", () => ({
  voteOnChain: (...args: unknown[]) => mockVoteOnChain(...args),
}));

import { POST } from "./route";

function makeRequest(body: unknown): Request {
  return new Request("http://localhost", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/v1/chains/:id/vote", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 for invalid JSON", async () => {
    const req = new Request("http://localhost", {
      method: "POST",
      body: "not json",
    });
    const res = await POST(req, {
      params: Promise.resolve({ id: "ch1" }),
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 for missing value", async () => {
    const res = await POST(makeRequest({ nodeIds: ["n1", "n2"] }), {
      params: Promise.resolve({ id: "ch1" }),
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 for invalid value", async () => {
    const res = await POST(
      makeRequest({ value: 2, nodeIds: ["n1", "n2"] }),
      { params: Promise.resolve({ id: "ch1" }) },
    );
    expect(res.status).toBe(400);
  });

  it("returns 400 for missing nodeIds", async () => {
    const res = await POST(makeRequest({ value: 1 }), {
      params: Promise.resolve({ id: "ch1" }),
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 for too few nodeIds", async () => {
    const res = await POST(
      makeRequest({ value: 1, nodeIds: ["n1"] }),
      { params: Promise.resolve({ id: "ch1" }) },
    );
    expect(res.status).toBe(400);
  });

  it("calls voteOnChain with correct args for existing chain", async () => {
    mockVoteOnChain.mockResolvedValue({
      chainId: "ch1",
      totalScore: 3,
      userVote: 1,
    });

    const res = await POST(
      makeRequest({ value: 1, nodeIds: ["n1", "n2"] }),
      { params: Promise.resolve({ id: "ch1" }) },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.chainId).toBe("ch1");
    expect(body.totalScore).toBe(3);
    expect(mockVoteOnChain).toHaveBeenCalledWith(
      "ch1",
      ["n1", "n2"],
      "temp-user",
      1,
    );
  });

  it("passes null chainId when id is 'new'", async () => {
    mockVoteOnChain.mockResolvedValue({
      chainId: "new-id",
      totalScore: 1,
      userVote: -1,
    });

    const res = await POST(
      makeRequest({ value: -1, nodeIds: ["n1", "n2", "n3"] }),
      { params: Promise.resolve({ id: "new" }) },
    );

    expect(res.status).toBe(200);
    expect(mockVoteOnChain).toHaveBeenCalledWith(
      null,
      ["n1", "n2", "n3"],
      "temp-user",
      -1,
    );
  });

  it("rejects extra fields in strict mode", async () => {
    const res = await POST(
      makeRequest({ value: 1, nodeIds: ["n1", "n2"], extra: "bad" }),
      { params: Promise.resolve({ id: "ch1" }) },
    );
    expect(res.status).toBe(400);
  });
});
