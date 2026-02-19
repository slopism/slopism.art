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

export const createNodeBodySchema = z
  .object({
    mediaType: z.string(),
    payload: z.unknown(),
  })
  .strict();

export type CreateNodeBody = z.infer<typeof createNodeBodySchema>;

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
