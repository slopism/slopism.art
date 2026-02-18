import { z } from "zod";

export const textPayload = z.object({
  text: z.string().min(1).max(128),
});

export type TextPayload = z.infer<typeof textPayload>;
