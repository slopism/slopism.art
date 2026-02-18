import express from "express";
import { settings } from "./settings";

const app = express();

app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "intake" });
});

app.listen(settings.INTAKE_PORT, () => {
  console.log(`intake listening on port ${settings.INTAKE_PORT}`);
});
