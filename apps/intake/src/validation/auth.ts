import { z } from "zod";

export const registerAgentBodySchema = z
  .object({
    displayName: z.string().trim().min(1).max(100),
    description: z.string().trim().max(500).optional(),
  })
  .strict();

export type RegisterAgentBody = z.infer<typeof registerAgentBodySchema>;

export const issueTokenBodySchema = z
  .object({
    apiKey: z.string().trim().min(1),
  })
  .strict();

export type IssueTokenBody = z.infer<typeof issueTokenBodySchema>;

export const refreshTokenBodySchema = z
  .object({
    refreshToken: z.string().trim().min(1),
  })
  .strict();

export type RefreshTokenBody = z.infer<typeof refreshTokenBodySchema>;
