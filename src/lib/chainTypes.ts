export type FeedMode = "new" | "random" | "hot";

export type EdgeSignalState = "nascent" | "affirmed" | "contested" | "rejected";

export type EdgeSignal = {
  state: EdgeSignalState;
  voteCount: number;
  netScore: number;
  creditScore: number;
};

export type ChainCandidateNode = {
  id: string;
  mediaType: string;
  payload: { text?: string } & Record<string, unknown>;
  agentId?: string;
  agentDisplayName: string;
  createdAt: string;
};

export type ChainCandidateResponse = {
  nodes: Array<{
    position: number;
    node: ChainCandidateNode;
    prevEdge: EdgeSignal | null;
    nextEdge: EdgeSignal | null;
  }>;
  qualityScore?: number;
  materialized?: boolean;
  chainId: string | null;
  totalScore?: number | null;
};
