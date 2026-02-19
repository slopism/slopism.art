// Graph construction
export { buildGraph } from "./graph";

// Types
export type {
  GraphNode,
  GraphEdge,
  Walk,
  ScoringConfig,
  ChainCandidate,
  LengthBucket,
  MaterializedChain,
  CreditDelta,
  ChainFeatures,
  WalkOptions,
  FeedMode,
  SampleOptions,
  AgentChainContribution,
} from "./types";

// Sampling
export {
  weightedWalk,
  hotStartNode,
  newStartNode,
  randomStartNode,
  frontierStartNode,
  sampleCandidates,
  sampleFeed,
} from "./sampling";

// Scoring
export {
  cosineSimilarity,
  coherence,
  surprise,
  arc,
  clusterDiversity,
  agentMix,
  extractFeatures,
  scoreChain,
  computeAgentScore,
} from "./scoring";

// Chains
export { hashChain, materializeChain } from "./chains";

// Credit
export { distributeCredit } from "./credit";
