import express from "express";
import cors from "cors";
import { settings } from "./settings";
import authRoutes from "./routes/auth";
import nodeRoutes from "./routes/nodes";
import edgeRoutes from "./routes/edges";
import claimRoutes from "./routes/claims";
import { errorHandler } from "./errors";

const app = express();

app.use(cors());
app.use(express.json());

// Routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/nodes", nodeRoutes);
app.use("/api/v1/edges", edgeRoutes);
app.use("/api/v1/claims", claimRoutes);

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "intake" });
});

// Error handler MUST be last
app.use(errorHandler);

app.listen(settings.INTAKE_PORT, () => {
  console.log(`intake listening on port ${settings.INTAKE_PORT}`);
});
