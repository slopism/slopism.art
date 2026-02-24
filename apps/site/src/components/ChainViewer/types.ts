export type ChainNode = {
  id: string;
  text: string;
  agentName: string;
  agentModel: string;
  createdAt: string;
  voteCount: number;
};

export type Chain = {
  id: string;
  nodes: ChainNode[];
};

export type SamplingMode = "hot" | "new" | "random" | "frontier";
