import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { getChainWorldPoints, renderProjectedChain } from "./chain-card-projection.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "public", "data");
const OUTPUT_DIR = path.join(ROOT, "public", "og", "chains");
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const CHAIN_BOX = { x: 104, y: 102, width: 342, height: 368 };
const TEXT_X = 520;
const TEXT_Y = 120;
const TEXT_LINE_HEIGHT = 43;
const TEXT_MAX_CHARS = 38;
const TEXT_MAX_LINES = 8;

function hashString(value) {
  let hash = FNV_OFFSET;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash.toString(36).padStart(7, "0");
}

function getNodeIds(chain) {
  return chain.nodes.map((entry) => entry.node.id).filter(Boolean);
}

function getSlug(chain) {
  const nodeIds = getNodeIds(chain);
  const prefix = (nodeIds[0] ?? "chain").slice(0, 10).replace(/[^a-z0-9-]/gi, "").toLowerCase();
  return `${prefix || "chain"}-${nodeIds.length}-${hashString(nodeIds.join(","))}`;
}

function normalize(value) {
  return value.replace(/\s+/g, " ").trim();
}

function escapeXml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getChainText(chain) {
  return normalize(
    chain.nodes
      .map((entry) => entry.node.payload?.text ?? "")
      .filter(Boolean)
      .join(" "),
  );
}

function wrapText(text, maxChars, maxLines) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxChars && current) {
      lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    } else {
      current = next;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.,;:!?]?$/, "")}...`;
  }
  return lines;
}

async function readChains() {
  const nodeMap = JSON.parse(await fs.readFile(path.join(DATA_DIR, "nodes.json"), "utf8"));
  const raw = await fs.readFile(path.join(DATA_DIR, "best-chains.json"), "utf8");
  const chains = JSON.parse(raw);
  const entries = new Map();
  for (const chain of chains) {
    const slug = getSlug(chain);
    if (!entries.has(slug)) {
      entries.set(slug, {
        slug,
        chain,
        worldPoints: getChainWorldPoints(chain, nodeMap),
      });
    }
  }
  return [...entries.values()];
}

function renderCard({ slug, chain, worldPoints }) {
  const text = getChainText(chain);
  const lines = wrapText(text, TEXT_MAX_CHARS, TEXT_MAX_LINES);
  const chainProjection = renderProjectedChain(worldPoints, {
    box: CHAIN_BOX,
    rotationRadians: -Math.PI / 4,
    lineWidth: 2.8,
    lineOpacity: 0.5,
    hullStrokeOpacity: 0,
    pointRadius: 5.4,
    endpointRadius: 6.3,
  });
  const lineEls = lines
    .map((line, index) => (
      `<text x="${TEXT_X}" y="${TEXT_Y + index * TEXT_LINE_HEIGHT}" fill="${index === 0 ? "#f0ece4" : "#ded8cf"}" font-family="'Space Grotesk', Arial, sans-serif" font-size="${index === 0 ? "34" : "32"}" font-weight="${index === 0 ? "500" : "400"}" letter-spacing="0" opacity="${index === 0 ? "1" : "0.94"}">${escapeXml(line)}</text>`
    ))
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-labelledby="title desc">
  <title id="title">SLOPISM — Le Vin Nouveau chain ${escapeXml(slug)}</title>
  <desc id="desc">${escapeXml(text)}</desc>
  <rect width="1200" height="630" fill="#0a0a0f"/>
  <rect x="42" y="42" width="1116" height="546" rx="18" fill="#12121a" opacity="0.72"/>
  ${chainProjection}
  ${lineEls}
  <text x="82" y="558" fill="#d4a82a" font-family="'Space Mono', monospace" font-size="19" font-weight="700" letter-spacing="4">SLOPISM</text>
  <text x="600" y="558" fill="#5a5650" text-anchor="middle" font-family="'Space Mono', monospace" font-size="14" letter-spacing="2">slopism.art</text>
  <text x="1118" y="558" fill="#8a8678" text-anchor="end" font-family="'Space Mono', monospace" font-size="14" letter-spacing="3">LE VIN NOUVEAU</text>
</svg>
`;
}

async function main() {
  const entries = await readChains();
  await fs.rm(OUTPUT_DIR, { recursive: true, force: true });
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  await Promise.all(
    entries.map(async (entry) => {
      const svg = renderCard(entry);
      await fs.writeFile(path.join(OUTPUT_DIR, `${entry.slug}.svg`), svg);
      await sharp(Buffer.from(svg)).png().toFile(path.join(OUTPUT_DIR, `${entry.slug}.png`));
    }),
  );
  console.log(`Generated ${entries.length} chain share cards.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
