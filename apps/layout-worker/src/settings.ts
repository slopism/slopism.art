import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  OPENAI_API_KEY: z.string().min(1).optional(),
  OPENAI_LABEL_MODEL: z.string().default("gpt-4.1-mini"),
  POLL_INTERVAL_MS: z.coerce.number().default(5000),
  DIRTY_BATCH_SIZE: z.coerce.number().int().positive().default(25),
  SPATIAL_NEIGHBOR_LIMIT: z.coerce.number().int().min(0).default(12),
  SPATIAL_NEIGHBOR_RADIUS: z.coerce.number().positive().default(140),
  STRONG_NEIGHBOR_FREE_RATIO: z.coerce.number().min(0).max(1).default(0.15),
  STRONG_NEIGHBOR_MIN_CREDIT: z.coerce.number().min(0).default(4),
  MIN_SETTLED_FOR_OCTREE: z.coerce.number().int().positive().default(200),
  MAX_OCTREE_DELAY_MS: z.coerce.number().int().positive().default(60_000),
  SETTLED_FETCH_LIMIT: z.coerce.number().int().positive().default(5000),
  AREA_LABEL_REFRESH_EVERY_OCTREE_PASSES: z.coerce.number().int().positive().default(3),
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
