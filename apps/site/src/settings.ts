import { z } from "zod";

const settingsSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z
    .string()
    .url()
    .default("https://slopism.art"),
  NEXT_PUBLIC_API_BASE_URL: z
    .string()
    .url()
    .default("https://slopism.art"),
  DATABASE_URL: z.string().min(1).optional(),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
});

/** Treat empty strings as undefined so optional() works correctly. */
function emptyToUndefined(val: string | undefined): string | undefined {
  return val || undefined;
}

const parsed = settingsSchema.safeParse({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
  DATABASE_URL: emptyToUndefined(process.env.DATABASE_URL),
  REDIS_URL: process.env.REDIS_URL,
  TURNSTILE_SECRET_KEY: emptyToUndefined(process.env.TURNSTILE_SECRET_KEY),
});

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten());
  throw new Error("Invalid environment variables. Check server logs.");
}

export const settings = parsed.data;
