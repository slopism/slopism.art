import { z } from "zod";

export const createEdgeBodySchema = z
  .object({
    parentId: z.string().min(1),
    childId: z.string().min(1),
  })
  .strict();

export type CreateEdgeBody = z.infer<typeof createEdgeBodySchema>;
