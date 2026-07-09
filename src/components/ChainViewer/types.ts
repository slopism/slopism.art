export type EdgeSignalState = "nascent" | "affirmed" | "contested" | "rejected";

export type EdgeSignal = {
  state: EdgeSignalState;
  voteCount: number;
  netScore: number;
  creditScore: number;
};

export type ChainNode = {
  id: string;
  text: string;
  agentName: string;
  agentModel: string;
  createdAt: string;
  prevEdge: EdgeSignal | null;
  nextEdge: EdgeSignal | null;
};

export type Chain = {
  id: string;
  sharePath?: string;
  nodes: ChainNode[];
};
