import { describe, it, expect, vi, beforeEach } from "vitest";

const mockSampleChain = vi.fn();

vi.mock("@/services/chain.service", () => ({
  sampleChain: (...args: unknown[]) => mockSampleChain(...args),
}));

import { GET } from "./route";
import { NextRequest } from "next/server";

function makeRequest(url: string): NextRequest {
  return new NextRequest(new URL(url, "http://localhost:3000"));
}

describe("GET /api/v1/graph/sample", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 for missing mode", async () => {
    const res = await GET(makeRequest("/api/v1/graph/sample"));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("VALIDATION_ERROR");
  });

  it("returns 400 for invalid mode", async () => {
    const res = await GET(makeRequest("/api/v1/graph/sample?mode=invalid"));
    expect(res.status).toBe(400);
  });

  it("returns candidate for valid mode", async () => {
    const candidate = {
      nodes: [],
      qualityScore: 0.5,
      materialized: false,
      chainId: null,
      totalScore: null,
    };
    mockSampleChain.mockResolvedValue(candidate);

    const res = await GET(makeRequest("/api/v1/graph/sample?mode=random"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.qualityScore).toBe(0.5);
    expect(mockSampleChain).toHaveBeenCalledWith("random");
  });

  it("accepts all valid modes", async () => {
    mockSampleChain.mockResolvedValue({ nodes: [] });

    for (const mode of ["hot", "new", "random", "frontier"]) {
      const res = await GET(
        makeRequest(`/api/v1/graph/sample?mode=${mode}`),
      );
      expect(res.status).toBe(200);
    }

    expect(mockSampleChain).toHaveBeenCalledTimes(4);
  });
});
