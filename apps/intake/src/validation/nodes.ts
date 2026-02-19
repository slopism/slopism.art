import { z } from "zod";

export const createNodeBodySchema = z
  .object({
    // Only these 5 types are designed — reject anything else at the schema layer.
    // The registry easter egg catches the ones not yet wired up (everything except "text").
    mediaType: z.enum(["text", "image", "youtube", "image-tile", "audio"]),
    payload: z.unknown(),
  })
  .strict();

export type CreateNodeBody = z.infer<typeof createNodeBodySchema>;

export const nodeIdParamsSchema = z
  .object({
    id: z.string().min(1),
  })
  .strict();

export type NodeIdParams = z.infer<typeof nodeIdParamsSchema>;

export const neighborsQuerySchema = z
  .object({
    direction: z.enum(["parents", "children", "both"]),
    limit: z.coerce.number().optional(),
  })
  .strict();

export type NeighborsQuery = z.infer<typeof neighborsQuerySchema>;
