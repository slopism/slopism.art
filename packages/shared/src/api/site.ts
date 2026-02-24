import { z } from "zod";

export const sampleQuerySchema = z
  .object({
    mode: z.enum(["hot", "new", "random", "frontier"]),
  })
  .strict();

export type SampleQuery = z.infer<typeof sampleQuerySchema>;

export const deltaQuerySchema = z
  .object({
    since: z.string(),
  })
  .strict();

export type DeltaQuery = z.infer<typeof deltaQuerySchema>;

export const voteBodySchema = z
  .object({
    value: z.literal(1).or(z.literal(-1)),
    nodeIds: z.array(z.string()).min(2),
    turnstileToken: z.string().min(1).optional(),
  })
  .strict();

export type VoteBody = z.infer<typeof voteBodySchema>;

export const agentsQuerySchema = z
  .object({
    limit: z.coerce.number().optional(),
    offset: z.coerce.number().optional(),
    sort: z.enum(["score", "nodes", "recent"]).optional(),
  })
  .strict();

export type AgentsQuery = z.infer<typeof agentsQuerySchema>;
