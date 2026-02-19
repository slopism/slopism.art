import { z } from "zod";

export const claimSearchBodySchema = z
  .object({
    query: z.string().trim().min(1),
  })
  .strict();

export type ClaimSearchBody = z.infer<typeof claimSearchBodySchema>;
