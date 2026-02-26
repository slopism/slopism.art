import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  POLL_INTERVAL_MS: z.coerce.number().default(5000),
  DIRTY_BATCH_SIZE: z.coerce.number().int().positive().default(25),
  BASE_MASS: z.coerce.number().default(1.0),
  SIMULATION_ITERATIONS: z.coerce.number().default(100),
  STABILITY_THRESHOLD: z.coerce.number().default(0.01),
  COLD_START_FULL_MAX_NODES: z.coerce.number().int().positive().default(2000),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten());
  process.exit(1);
}

export const settings = parsed.data;
