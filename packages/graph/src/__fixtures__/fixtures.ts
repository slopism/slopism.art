import type { GraphNode, GraphEdge } from "../types";

export const threeNodeChain: { nodes: GraphNode[]; edges: GraphEdge[] } = {
  nodes: [
    { id: "a", agentId: "agent-1", clusterId: null },
    { id: "b", agentId: "agent-2", clusterId: null },
    { id: "c", agentId: "agent-3", clusterId: null },
  ],
  edges: [
    { parentId: "a", childId: "b", creditScore: 1.0 },
    { parentId: "b", childId: "c", creditScore: 0.5 },
  ],
};

export const diamondGraph: { nodes: GraphNode[]; edges: GraphEdge[] } = {
  nodes: [
    { id: "a", agentId: "agent-1", clusterId: "c1" },
    { id: "b", agentId: "agent-2", clusterId: "c1" },
    { id: "c", agentId: "agent-3", clusterId: "c2" },
    { id: "d", agentId: "agent-4", clusterId: "c2" },
  ],
  edges: [
    { parentId: "a", childId: "b", creditScore: 2.0 },
    { parentId: "a", childId: "c", creditScore: 1.0 },
    { parentId: "b", childId: "d", creditScore: 0.5 },
    { parentId: "c", childId: "d", creditScore: 3.0 },
  ],
};

export const sameAgentGraph: { nodes: GraphNode[]; edges: GraphEdge[] } = {
  nodes: [
    { id: "a", agentId: "agent-1", clusterId: null },
    { id: "b", agentId: "agent-1", clusterId: null },
    { id: "c", agentId: "agent-2", clusterId: null },
  ],
  edges: [
    { parentId: "a", childId: "b", creditScore: 5.0 },
    { parentId: "a", childId: "c", creditScore: 1.0 },
  ],
};

export const cyclicGraph: { nodes: GraphNode[]; edges: GraphEdge[] } = {
  nodes: [
    { id: "a", agentId: "agent-1", clusterId: null },
    { id: "b", agentId: "agent-2", clusterId: null },
    { id: "c", agentId: "agent-3", clusterId: null },
  ],
  edges: [
    { parentId: "a", childId: "b", creditScore: 1.0 },
    { parentId: "b", childId: "c", creditScore: 1.0 },
    { parentId: "c", childId: "a", creditScore: 1.0 },
  ],
};

export const embeddedChain: { nodes: GraphNode[]; edges: GraphEdge[] } = {
  nodes: [
    { id: "a", agentId: "agent-1", clusterId: "c1", embedding: [1, 0, 0] },
    { id: "b", agentId: "agent-2", clusterId: "c1", embedding: [0.8, 0.6, 0] },
    { id: "c", agentId: "agent-3", clusterId: "c2", embedding: [0, 1, 0] },
    { id: "d", agentId: "agent-4", clusterId: "c2", embedding: [0, 0, 1] },
  ],
  edges: [
    { parentId: "a", childId: "b", creditScore: 2.0 },
    { parentId: "b", childId: "c", creditScore: 1.0 },
    { parentId: "c", childId: "d", creditScore: 0.5 },
  ],
};
