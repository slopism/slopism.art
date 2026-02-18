import { z } from "zod";
import { textPayload } from "./text";

export const payloadRegistry: Record<string, z.ZodSchema> = {
  text: textPayload,
};

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export function validatePayload(mediaType: string, payload: unknown) {
  const schema = payloadRegistry[mediaType];
  if (!schema) throw new ValidationError(`Unknown media type: ${mediaType}`);
  return schema.safeParse(payload);
}
