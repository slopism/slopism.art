import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  POLL_INTERVAL_MS: z.coerce.number().default(5000),
  BASE_MASS: z.coerce.number().default(1.0),
  SIMULATION_ITERATIONS: z.coerce.number().default(100),
  STABILITY_THRESHOLD: z.coerce.number().default(0.01),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
});

export const settings = envSchema.parse(process.env);
