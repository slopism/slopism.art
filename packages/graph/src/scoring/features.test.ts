import { describe, it, expect } from "vitest";
import {
  cosineSimilarity,
  coherence,
  surprise,
  arc,
  clusterDiversity,
  agentMix,
} from "./features";

describe("cosineSimilarity", () => {
  it("returns 1.0 for identical vectors", () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1.0);
  });

  it("returns 0.0 for orthogonal vectors", () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0.0);
  });

  it("returns -1.0 for opposite vectors", () => {
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1.0);
  });

  it("returns 0 for empty vectors", () => {
    expect(cosineSimilarity([], [])).toBe(0);
  });

  it("returns 0 for zero vectors", () => {
    expect(cosineSimilarity([0, 0], [0, 0])).toBe(0);
  });
});

describe("coherence", () => {
  it("returns 1.0 for identical consecutive embeddings", () => {
    const emb = [1, 0, 0];
    expect(coherence([emb, emb, emb])).toBeCloseTo(1.0);
  });

  it("returns 0.0 for orthogonal consecutive embeddings", () => {
    expect(coherence([[1, 0], [0, 1]])).toBeCloseTo(0.0);
  });

  it("returns 0 for single embedding", () => {
    expect(coherence([[1, 0, 0]])).toBe(0);
  });

  it("returns 0 for empty array", () => {
    expect(coherence([])).toBe(0);
  });
});

describe("surprise", () => {
  it("returns 0.0 for identical embeddings", () => {
    const emb = [1, 0, 0];
    expect(surprise([emb, emb])).toBeCloseTo(0.0);
  });

  it("returns 1.0 for orthogonal embeddings", () => {
    expect(surprise([[1, 0], [0, 1]])).toBeCloseTo(1.0);
  });
});

describe("arc", () => {
  it("returns 0.0 when first and last are identical", () => {
    expect(arc([[1, 0], [0, 1], [1, 0]])).toBeCloseTo(0.0);
  });

  it("returns 1.0 when first and last are orthogonal", () => {
    expect(arc([[1, 0], [1, 0], [0, 1]])).toBeCloseTo(1.0);
  });

  it("returns 0 for single embedding", () => {
    expect(arc([[1, 0]])).toBe(0);
  });
});

describe("clusterDiversity", () => {
  it("counts distinct non-null clusters", () => {
    expect(clusterDiversity(["c1", "c2", "c1", "c3"])).toBe(3);
  });

  it("ignores null clusters", () => {
    expect(clusterDiversity([null, "c1", null])).toBe(1);
  });

  it("returns 0 for all null", () => {
    expect(clusterDiversity([null, null])).toBe(0);
  });
});

describe("agentMix", () => {
  it("returns 1.0 when all agents are unique", () => {
    expect(agentMix(["a1", "a2", "a3"], 3)).toBeCloseTo(1.0);
  });

  it("returns fraction when agents repeat", () => {
    expect(agentMix(["a1", "a1", "a2"], 3)).toBeCloseTo(2 / 3);
  });

  it("returns 0 for zero length", () => {
    expect(agentMix([], 0)).toBe(0);
  });
});
