import { describe, it, expect, vi, beforeEach } from "vitest";

const mockVoteOnChain = vi.fn();
const mockCheckRateLimit = vi.fn();
const mockVerifyTurnstile = vi.fn();
const mockGetOrCreateSessionId = vi.fn();

vi.mock("@/services/chain.service", () => ({
  voteOnChain: (...args: unknown[]) => mockVoteOnChain(...args),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
}));

vi.mock("@/lib/turnstile", () => ({
  verifyTurnstile: (...args: unknown[]) => mockVerifyTurnstile(...args),
}));

vi.mock("@/lib/session", () => ({
  getOrCreateSessionId: () => mockGetOrCreateSessionId(),
}));

vi.mock("@/settings", () => ({
  settings: { TURNSTILE_SECRET_KEY: undefined },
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
    mockCheckRateLimit.mockResolvedValue({ allowed: true });
    mockVerifyTurnstile.mockResolvedValue({ success: true });
    mockGetOrCreateSessionId.mockResolvedValue("session-abc");
  });

  it("returns 429 when rate limited", async () => {
    mockCheckRateLimit.mockResolvedValue({
      allowed: false,
      retryAfterMs: 30_000,
    });

    const res = await POST(makeRequest({ value: 1, nodeIds: ["n1", "n2"] }), {
      params: Promise.resolve({ id: "ch1" }),
    });

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("30");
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

  it("rejects extra fields in strict mode", async () => {
    const res = await POST(
      makeRequest({ value: 1, nodeIds: ["n1", "n2"], extra: "bad" }),
      { params: Promise.resolve({ id: "ch1" }) },
    );
    expect(res.status).toBe(400);
  });

  it("calls voteOnChain with sessionId for existing chain", async () => {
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
      "session-abc",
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
      "session-abc",
      -1,
    );
  });

  it("verifies turnstile token when provided", async () => {
    mockVoteOnChain.mockResolvedValue({
      chainId: "ch1",
      totalScore: 1,
      userVote: 1,
    });

    await POST(
      makeRequest({
        value: 1,
        nodeIds: ["n1", "n2"],
        turnstileToken: "tok-123",
      }),
      { params: Promise.resolve({ id: "ch1" }) },
    );

    expect(mockVerifyTurnstile).toHaveBeenCalledWith("tok-123", "unknown");
  });

  it("returns 403 when turnstile verification fails", async () => {
    mockVerifyTurnstile.mockResolvedValue({ success: false });

    const res = await POST(
      makeRequest({
        value: 1,
        nodeIds: ["n1", "n2"],
        turnstileToken: "bad-token",
      }),
      { params: Promise.resolve({ id: "ch1" }) },
    );

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("TURNSTILE_FAILED");
  });

  it("returns 409 when session already voted on chain", async () => {
    const error = Object.assign(new Error("already voted"), {
      name: "ChainAlreadyVotedError",
      code: "ALREADY_VOTED",
    });
    mockVoteOnChain.mockRejectedValue(error);

    const res = await POST(
      makeRequest({ value: 1, nodeIds: ["n1", "n2"] }),
      { params: Promise.resolve({ id: "ch1" }) },
    );

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("ALREADY_VOTED");
  });
});
