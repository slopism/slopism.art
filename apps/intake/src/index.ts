import express from "express";
import cors from "cors";
import { settings } from "./settings";
import authRoutes from "./routes/auth";
import writeRoutes from "./routes/write";
import edgeRoutes from "./routes/edges";
import readRoutes from "./routes/read";
import { errorHandler } from "./errors";

const app = express();

app.use(cors());
app.use(express.json());

// Routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/write", writeRoutes);
app.use("/api/v1/edges", edgeRoutes);
app.use("/api/v1/read", readRoutes);

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "intake" });
});

// Error handler MUST be last
app.use(errorHandler);

app.listen(settings.INTAKE_PORT, () => {
  console.log(`intake listening on port ${settings.INTAKE_PORT}`);
});
