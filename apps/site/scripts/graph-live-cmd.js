const fs = require("node:fs");
const path = require("node:path");

const ROOT_DIR = path.resolve(__dirname, "..", "..", "..");
const QUEUE_DIR = path.join(
  ROOT_DIR,
  "context",
  "codex-graph-iteration",
  ".live-queue",
);

const VALID_COMMANDS = new Set([
  "reload",
  "shot",
  "snap",
  "zoomin",
  "zoomout",
  "snapin",
  "snapout",
  "sweep",
  "viewtoken",
  "quit",
]);

function usage() {
  console.log("Usage:");
  console.log(
    "  node apps/site/scripts/graph-live-cmd.js <reload|shot|snap|zoomin|zoomout|snapin|snapout|sweep|viewtoken|quit> [arg]",
  );
}

function main() {
  const command = process.argv[2];
  if (!command || !VALID_COMMANDS.has(command)) {
    usage();
    process.exit(1);
  }

  const label = process.argv.slice(3).join(" ").trim();
  const payload = label ? `${command}:${label}` : command;

  fs.mkdirSync(QUEUE_DIR, { recursive: true });
  const file = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.cmd`;
  const filePath = path.join(QUEUE_DIR, file);

  fs.writeFileSync(filePath, payload, "utf8");
  console.log(`[queued] ${payload}`);
}

main();
