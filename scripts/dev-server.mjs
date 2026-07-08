import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SERVE_DIR = path.resolve(ROOT, process.argv[2] ?? "dist");
const PORT = Number(process.env.PORT ?? 4173);

const TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

function buildOnce() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["scripts/build-site.mjs"], {
      cwd: ROOT,
      stdio: "inherit",
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`build failed with exit ${code}`));
    });
  });
}

async function resolveFile(urlPath) {
  const cleanPath = decodeURIComponent(urlPath.split("?")[0]);
  const direct = path.join(SERVE_DIR, cleanPath);
  const candidates = [
    direct,
    path.join(direct, "index.html"),
    path.join(SERVE_DIR, "404.html"),
  ];
  for (const candidate of candidates) {
    const normalized = path.normalize(candidate);
    if (!normalized.startsWith(SERVE_DIR)) continue;
    try {
      const stat = await fs.stat(normalized);
      if (stat.isFile()) return normalized;
    } catch {
      // Try next candidate.
    }
  }
  return null;
}

await buildOnce();

const server = http.createServer(async (req, res) => {
  const filePath = await resolveFile(req.url ?? "/");
  if (!filePath) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(filePath.endsWith("404.html") ? 404 : 200, {
    "Content-Type": TYPES[ext] ?? "application/octet-stream",
  });
  res.end(await fs.readFile(filePath));
});

server.listen(PORT, () => {
  console.log(`static Slopism site: http://localhost:${PORT}`);
});
