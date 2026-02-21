const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT_DIR = path.resolve(__dirname, "..", "..", "..");
const URL = process.env.GRAPH_LIVE_URL || "http://localhost:3000/le-vin-nouveau";
const OUT_DIR = path.join(ROOT_DIR, "context", "codex-graph-iteration");
const QUEUE_DIR = path.join(OUT_DIR, ".live-queue");
const SHOT_WAIT_MS = parseInt(process.env.GRAPH_LIVE_WAIT_MS || "3000", 10);
const ZOOM_STEPS = parseInt(process.env.GRAPH_LIVE_ZOOM_STEPS || "6", 10);
const ZOOM_DELTA = parseInt(process.env.GRAPH_LIVE_ZOOM_DELTA || "750", 10);
const ZOOM_STEP_WAIT_MS = parseInt(
  process.env.GRAPH_LIVE_ZOOM_STEP_WAIT_MS || "120",
  10,
);
const ZOOM_SETTLE_MS = parseInt(process.env.GRAPH_LIVE_ZOOM_SETTLE_MS || "1400", 10);
const POLL_MS = 200;

let browser = null;
let page = null;
let busy = false;
let stopping = false;

function isoStamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function sanitizeLabel(value) {
  return value.toLowerCase().replace(/[^a-z0-9-_]+/g, "-").replace(/^-+|-+$/g, "");
}

function ensureDirs() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(QUEUE_DIR, { recursive: true });
}

function clearQueue() {
  const files = fs.readdirSync(QUEUE_DIR).filter((f) => f.endsWith(".cmd"));
  for (const file of files) {
    fs.unlinkSync(path.join(QUEUE_DIR, file));
  }
}

function listQueueFiles() {
  return fs
    .readdirSync(QUEUE_DIR)
    .filter((f) => f.endsWith(".cmd"))
    .sort((a, b) => a.localeCompare(b));
}

function parseCommand(payload) {
  const [rawName, rawArg] = payload.split(":", 2);
  return {
    name: (rawName || "").trim(),
    arg: (rawArg || "").trim(),
  };
}

async function takeScreenshot(label = "") {
  const suffix = label ? `-${sanitizeLabel(label)}` : "";
  const outPath = path.join(OUT_DIR, `graph-${isoStamp()}${suffix}.png`);
  await page.screenshot({ path: outPath, fullPage: true });
  console.log(`[shot] ${outPath}`);
}

async function reloadPage() {
  await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
  console.log("[ok] reloaded");
}

async function zoomFocusPoint() {
  const canvasBox = await page
    .locator("canvas")
    .first()
    .boundingBox()
    .catch(() => null);
  if (canvasBox) {
    return {
      x: Math.floor(canvasBox.x + canvasBox.width * 0.5),
      y: Math.floor(canvasBox.y + canvasBox.height * 0.5),
    };
  }

  const viewport = page.viewportSize();
  const width = viewport?.width ?? 1600;
  const height = viewport?.height ?? 900;
  return {
    x: Math.floor(width * 0.45),
    y: Math.floor(height * 0.4),
  };
}

async function zoomAndCapture(direction, label = "", withReload = false) {
  if (withReload) {
    await reloadPage();
    if (SHOT_WAIT_MS > 0) await page.waitForTimeout(SHOT_WAIT_MS);
  }

  const { x, y } = await zoomFocusPoint();
  await page.mouse.move(x, y);

  await zoom(direction, ZOOM_STEPS);

  if (ZOOM_SETTLE_MS > 0) {
    await page.waitForTimeout(ZOOM_SETTLE_MS);
  }

  const suffix = label || `zoom-${direction}`;
  await takeScreenshot(suffix);
}

async function zoom(direction, steps) {
  const delta = direction === "in" ? -ZOOM_DELTA : ZOOM_DELTA;
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, delta);
    if (ZOOM_STEP_WAIT_MS > 0) {
      await page.waitForTimeout(ZOOM_STEP_WAIT_MS);
    }
  }
}

function withSuffix(label, suffix) {
  if (!label) return suffix;
  return `${label}-${suffix}`;
}

async function sweepCapture(label = "") {
  const prefix = label || "sweep";
  const { x, y } = await zoomFocusPoint();
  await page.mouse.move(x, y);

  await takeScreenshot(withSuffix(prefix, "base"));
  await zoom("out", ZOOM_STEPS);
  if (ZOOM_SETTLE_MS > 0) await page.waitForTimeout(ZOOM_SETTLE_MS);
  await takeScreenshot(withSuffix(prefix, "out"));

  await zoom("in", ZOOM_STEPS * 2);
  if (ZOOM_SETTLE_MS > 0) await page.waitForTimeout(ZOOM_SETTLE_MS);
  await takeScreenshot(withSuffix(prefix, "in"));
}

async function runCommand(command) {
  if (command.name === "reload") {
    await reloadPage();
    return;
  }

  if (command.name === "shot") {
    await takeScreenshot(command.arg);
    return;
  }

  if (command.name === "snap") {
    await reloadPage();
    if (SHOT_WAIT_MS > 0) {
      await page.waitForTimeout(SHOT_WAIT_MS);
    }
    await takeScreenshot(command.arg);
    return;
  }

  if (command.name === "zoomin") {
    await zoomAndCapture("in", command.arg, false);
    return;
  }

  if (command.name === "zoomout") {
    await zoomAndCapture("out", command.arg, false);
    return;
  }

  if (command.name === "snapin") {
    await zoomAndCapture("in", command.arg, true);
    return;
  }

  if (command.name === "snapout") {
    await zoomAndCapture("out", command.arg, true);
    return;
  }

  if (command.name === "sweep") {
    await sweepCapture(command.arg);
    return;
  }

  if (command.name === "viewtoken") {
    if (!command.arg) {
      console.log("[warn] viewtoken requires a token argument");
      return;
    }
    const ok = await page.evaluate((token) => {
      const api = (window).__graphDebug;
      if (!api || typeof api.applyViewToken !== "function") return false;
      return api.applyViewToken(token);
    }, command.arg);
    console.log(ok ? "[ok] applied view token" : "[warn] failed to apply view token");
    return;
  }

  if (command.name === "quit") {
    await shutdown();
    return;
  }

  console.log(`[warn] unknown command: ${command.name}`);
}

async function processQueue() {
  if (busy || stopping) return;
  const files = listQueueFiles();
  if (files.length === 0) return;

  const next = files[0];
  const filePath = path.join(QUEUE_DIR, next);
  const payload = fs.readFileSync(filePath, "utf8").trim();
  fs.unlinkSync(filePath);

  busy = true;
  try {
    const command = parseCommand(payload);
    console.log(`[cmd] ${command.name}${command.arg ? ` (${command.arg})` : ""}`);
    await runCommand(command);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[error] ${message}`);
  } finally {
    busy = false;
  }
}

async function shutdown() {
  if (stopping) return;
  stopping = true;
  console.log("[live] shutting down");
  try {
    if (page) await page.close();
    if (browser) await browser.close();
  } finally {
    process.exit(0);
  }
}

async function main() {
  ensureDirs();
  clearQueue();

  browser = await chromium.launch({
    headless: false,
    args: [
      "--use-gl=angle",
      // "--use-angle=swiftshader",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1600, height: 900 },
  });
  page = await context.newPage();

  page.on("response", (res) => {
    const url = res.url();
    if (url.includes("/api/v1/graph/sample") || url.includes("/api/v1/graph/chain-overlay")) {
      console.log(`[api] ${res.status()} ${url}`);
    }
  });

  page.on("pageerror", (error) => {
    console.error(`[pageerror] ${error.message}`);
  });

  await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
  console.log(`[live] opened ${URL}`);
  console.log(`[live] queue: ${QUEUE_DIR}`);
  console.log(
    "[live] commands: reload | shot[:label] | snap[:label] | zoomin[:label] | zoomout[:label] | snapin[:label] | snapout[:label] | sweep[:label] | quit",
  );

  setInterval(() => {
    void processQueue();
  }, POLL_MS);
}

process.on("SIGINT", () => {
  void shutdown();
});
process.on("SIGTERM", () => {
  void shutdown();
});

main().catch((error) => {
  const message = error instanceof Error ? error.stack || error.message : String(error);
  console.error(message);
  process.exit(1);
});
