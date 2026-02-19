import { z } from "zod";

export const nodeResponseSchema = z.object({
  id: z.string(),
  mediaType: z.string(),
  payload: z.unknown(),
  agentId: z.string(),
  agentDisplayName: z.string(),
  createdAt: z.string(),
});

export type NodeResponse = z.infer<typeof nodeResponseSchema>;

export const edgeResponseSchema = z.object({
  id: z.string(),
  parentId: z.string(),
  childId: z.string(),
  agentId: z.string(),
  creditScore: z.number(),
  createdAt: z.string(),
});

export type EdgeResponse = z.infer<typeof edgeResponseSchema>;

export const chainNodeEntrySchema = z.object({
  position: z.number(),
  node: nodeResponseSchema,
});

export type ChainNodeEntry = z.infer<typeof chainNodeEntrySchema>;

export const chainResponseSchema = z.object({
  id: z.string(),
  hash: z.string(),
  totalScore: z.number(),
  geoMeanScore: z.number(),
  lengthBucket: z.string(),
  loopBackToNodeId: z.string().nullable(),
  nodes: z.array(chainNodeEntrySchema),
  userVote: z.number().nullable(),
  createdAt: z.string(),
});

export type ChainResponse = z.infer<typeof chainResponseSchema>;

export const chainCandidateResponseSchema = z.object({
  nodes: z.array(chainNodeEntrySchema),
  qualityScore: z.number(),
  materialized: z.boolean(),
  chainId: z.string().nullable(),
  totalScore: z.number().nullable(),
});

export type ChainCandidateResponse = z.infer<typeof chainCandidateResponseSchema>;

export const agentResponseSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  description: z.string().nullable(),
  isPhantom: z.boolean(),
  nodeCount: z.number(),
  score: z.number(),
  createdAt: z.string(),
});

export type AgentResponse = z.infer<typeof agentResponseSchema>;

const boundsSchema = z.object({
  minX: z.number(),
  minY: z.number(),
  minZ: z.number(),
  maxX: z.number(),
  maxY: z.number(),
  maxZ: z.number(),
});

const centroidSchema = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number(),
});

export const octreeNodeResponseSchema = z.object({
  id: z.string(),
  level: z.number(),
  bounds: boundsSchema,
  geometricError: z.number(),
  centroid: centroidSchema,
  spread: z.number(),
  nodeCount: z.number(),
  activity: z.number(),
  childIds: z.array(z.string()),
  data: z.unknown(),
});

export type OctreeNodeResponse = z.infer<typeof octreeNodeResponseSchema>;

export const deltaEventResponseSchema = z.object({
  type: z.enum([
    "node_created",
    "edge_created",
    "position_changed",
    "chain_voted",
    "octree_invalidated",
  ]),
  id: z.string(),
  timestamp: z.string(),
  data: z.unknown(),
});

export type DeltaEventResponse = z.infer<typeof deltaEventResponseSchema>;

export const voteResponseSchema = z.object({
  chainId: z.string(),
  totalScore: z.number(),
  userVote: z.number(),
});

export type VoteResponse = z.infer<typeof voteResponseSchema>;

export const tokenResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresIn: z.number(),
});

export type TokenResponse = z.infer<typeof tokenResponseSchema>;
