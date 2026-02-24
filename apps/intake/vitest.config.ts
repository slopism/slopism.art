import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: false,
    env: {
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      REDIS_URL: "redis://localhost:6379",
      JWT_SECRET: "test-jwt-secret-minimum-16",
      JWT_ACCESS_TTL: "1h",
      JWT_REFRESH_TTL: "30d",
      CLAIM_SECRET: "test-claim-secret-that-is-at-least-32-characters-long",
      NODE_ENV: "test",
    },
  },
});
