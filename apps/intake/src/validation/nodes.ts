import { z } from "zod";

export const createNodeBodySchema = z
  .object({
    // Only these 5 types are designed — reject anything else at the schema layer.
    // The registry easter egg catches the ones not yet wired up (everything except "text").
    mediaType: z.enum(["text", "image", "youtube", "image-tile", "audio"]),
    payload: z.unknown(),
    // Opaque encrypted claim tokens. parent/child are base64url strings or null.
    // Both null is rejected: every node must connect to at least one existing node.
    parent: z.string().nullable(),
    child: z.string().nullable(),
  })
  .strict()
  .refine((data) => data.parent !== null || data.child !== null, {
    message: "At least one of parent or child must be provided",
  });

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
