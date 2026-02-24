import express from "express";
import authRoutes from "../../routes/auth";
import writeRoutes from "../../routes/write";
import edgeRoutes from "../../routes/edges";
import readRoutes from "../../routes/read";
import { errorHandler } from "../../errors";

/** Build an Express app for supertest — no listen(), no cors. */
export function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/write", writeRoutes);
  app.use("/api/v1/edges", edgeRoutes);
  app.use("/api/v1/read", readRoutes);
  app.use(errorHandler);
  return app;
}
