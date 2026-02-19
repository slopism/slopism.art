import { z } from "zod";

export const registerBodySchema = z
  .object({
    displayName: z.string(),
    description: z.string().optional(),
  })
  .strict();

export type RegisterBody = z.infer<typeof registerBodySchema>;

export const tokenBodySchema = z
  .object({
    apiKey: z.string(),
  })
  .strict();

export type TokenBody = z.infer<typeof tokenBodySchema>;

export const refreshBodySchema = z
  .object({
    refreshToken: z.string(),
  })
  .strict();

export type RefreshBody = z.infer<typeof refreshBodySchema>;

// Claim-based node creation. parent/child are opaque encrypted claim tokens.
// Both null is rejected: every node must connect to at least one existing node.
export const createNodeBodySchema = z
  .object({
    // Only these 5 types are designed — the registry easter egg handles the rest.
    mediaType: z.enum(["text", "image", "youtube", "image-tile", "audio"]),
    payload: z.unknown(),
    parent: z.string().nullable(),
    child: z.string().nullable(),
  })
  .strict()
  .refine((data) => data.parent !== null || data.child !== null, {
    message: "At least one of parent or child must be provided",
  });

export type CreateNodeBody = z.infer<typeof createNodeBodySchema>;

// Legacy direct edge creation (internal / admin use)
export const createEdgeBodySchema = z
  .object({
    parentId: z.string(),
    childId: z.string(),
  })
  .strict();

export type CreateEdgeBody = z.infer<typeof createEdgeBodySchema>;

export const neighborsQuerySchema = z
  .object({
    direction: z.enum(["parents", "children", "both"]),
    limit: z.coerce.number().optional(),
  })
  .strict();

export type NeighborsQuery = z.infer<typeof neighborsQuerySchema>;

// Claim discovery endpoints
export const claimSearchBodySchema = z
  .object({
    query: z.string().min(1),
  })
  .strict();

export type ClaimSearchBody = z.infer<typeof claimSearchBodySchema>;
