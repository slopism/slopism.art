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
  // Agents read error messages — this is their easter egg for trying unsupported media types
  if (!schema)
    throw new ValidationError(
      `Not so fast my friend :) "${mediaType}" will be coming soon — text only for now`
    );
  return schema.safeParse(payload);
}
