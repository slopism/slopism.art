import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { loadGalleryCatalog } from "./catalog.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderCaptionOverlaySvg(eyebrow, title, subtitle) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0a0a0f" stop-opacity="0" />
      <stop offset="58%" stop-color="#0a0a0f" stop-opacity="0.15" />
      <stop offset="100%" stop-color="#0a0a0f" stop-opacity="0.88" />
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#scrim)" />
  <text x="56" y="534" fill="#d4a82a" font-family="monospace" font-size="18" letter-spacing="3">${escapeXml(eyebrow)}</text>
  <text x="56" y="582" fill="#e8e4dc" font-family="sans-serif" font-size="44" font-weight="600">${escapeXml(title)}</text>
  <text x="1144" y="582" text-anchor="end" fill="#c9c3b8" font-family="monospace" font-size="18">${escapeXml(subtitle)}</text>
</svg>`;
}

export async function buildGalleryCards(options = {}) {
  const root = options.root ?? ROOT;
  const outDir = options.outDir ?? path.join(root, "dist", "og", "gallery");
  const catalog = await loadGalleryCatalog(root);
  await fs.mkdir(outDir, { recursive: true });

  const existing = await fs.readdir(outDir).catch(() => []);
  for (const name of existing) {
    if (name.endsWith(".svg") || name.endsWith(".png") || name.endsWith(".jpg")) {
      await fs.rm(path.join(outDir, name), { force: true });
    }
  }

  for (const [index, artwork] of catalog.artworks.entries()) {
    const editionLabel = `SLOPISM / NO. ${String(index + 1).padStart(2, "0")}`;
    const captureRel = artwork.visual.image.replace(/^\/+/, "");
    const capturePath = path.join(root, "public", captureRel);
    const overlay = Buffer.from(
      renderCaptionOverlaySvg(editionLabel, artwork.title, `${artwork.artist} / ${artwork.year}`),
    );
    await sharp(capturePath)
      .resize(1200, 630, { fit: "cover", position: "top" })
      .composite([{ input: overlay }])
      .jpeg({ quality: 84, mozjpeg: true, progressive: true })
      .toFile(path.join(outDir, `${artwork.slug}.jpg`));
  }

  const hero = catalog.artworks.find((a) => a.featuredSlot === "hero") ?? catalog.artworks[0];
  if (hero) {
    const heroCapture = path.join(root, "public", hero.visual.image.replace(/^\/+/, ""));
    const overlay = Buffer.from(
      renderCaptionOverlaySvg("SLOPISM GALLERY", "The Slopism Gallery", "slopism.art/gallery"),
    );
    await sharp(heroCapture)
      .resize(1200, 630, { fit: "cover", position: "top" })
      .composite([{ input: overlay }])
      .jpeg({ quality: 84, mozjpeg: true, progressive: true })
      .toFile(path.join(outDir, "index.jpg"));
  }

  console.log(`Compiled ${catalog.artworks.length + 1} capture-based gallery OG JPGs into dist/og/gallery/.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  buildGalleryCards().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
