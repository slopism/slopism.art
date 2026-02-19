export type GraphNode = {
  id: string;
  agentId: string;
  clusterId: string | null;
  embedding?: number[];
};

export type GraphEdge = {
  parentId: string;
  childId: string;
  creditScore: number;
};

export type Walk = string[];

export type ScoringConfig = {
  weights: {
    coherence: number;
    surprise: number;
    arc: number;
    clusterDiversity: number;
    agentMix: number;
  };
  maxWalkLength: number;
  creditPerVote: number;
};

export type ChainCandidate = {
  nodeIds: string[];
  qualityScore: number;
  hash: string;
};

export type LengthBucket = "micro" | "short" | "medium" | "long";

export type MaterializedChain = {
  nodeIds: string[];
  fullText: string;
  geoMeanScore: number;
  lengthBucket: LengthBucket;
  hash: string;
};

export type CreditDelta = {
  parentId: string;
  childId: string;
  creditDelta: number;
};

export type ChainFeatures = {
  coherence: number;
  surprise: number;
  arc: number;
  clusterDiversity: number;
  agentMix: number;
};

export type WalkOptions = {
  /** If true, terminate walk when next node has same agentId as current */
  enforceAgentDiversity?: boolean;
};
