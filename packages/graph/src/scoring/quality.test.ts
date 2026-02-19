import { describe, it, expect } from "vitest";
import { scoreChain } from "./quality";
import type { ChainFeatures, ScoringConfig } from "../types";

const defaultConfig: ScoringConfig = {
  weights: {
    coherence: 0.1,
    surprise: 0.3,
    arc: 0.2,
    clusterDiversity: 0.2,
    agentMix: 0.2,
  },
  maxWalkLength: 20,
  creditPerVote: 0.1,
};

describe("scoreChain", () => {
  it("computes weighted sum of features", () => {
    const features: ChainFeatures = {
      coherence: 1.0,
      surprise: 0.5,
      arc: 0.8,
      clusterDiversity: 3,
      agentMix: 0.75,
    };

    const score = scoreChain(features, defaultConfig);
    const expected =
      0.1 * 1.0 + 0.3 * 0.5 + 0.2 * 0.8 + 0.2 * 3 + 0.2 * 0.75;
    expect(score).toBeCloseTo(expected);
  });

  it("returns 0 when all features are 0", () => {
    const features: ChainFeatures = {
      coherence: 0,
      surprise: 0,
      arc: 0,
      clusterDiversity: 0,
      agentMix: 0,
    };
    expect(scoreChain(features, defaultConfig)).toBe(0);
  });

  it("respects weight configuration", () => {
    const features: ChainFeatures = {
      coherence: 1.0,
      surprise: 0,
      arc: 0,
      clusterDiversity: 0,
      agentMix: 0,
    };

    const config1: ScoringConfig = {
      ...defaultConfig,
      weights: { ...defaultConfig.weights, coherence: 0.5 },
    };
    const config2: ScoringConfig = {
      ...defaultConfig,
      weights: { ...defaultConfig.weights, coherence: 1.0 },
    };

    expect(scoreChain(features, config1)).toBeCloseTo(0.5);
    expect(scoreChain(features, config2)).toBeCloseTo(1.0);
  });
});
