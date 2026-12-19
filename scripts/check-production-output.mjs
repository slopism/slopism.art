import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadGalleryCatalog } from "./catalog.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT, "dist");
const FRAMES_DIR = path.join(ROOT, "src", "lib", "polycss", "frames");
const BUILTIN_STAGES = new Set(["gallery-tv", "fullscreen"]);

async function assertFileExists(relPath, errors) {
  const fullPath = path.join(DIST_DIR, relPath);
  try {
    const stat = await fs.stat(fullPath);
    if (!stat.isFile() || stat.size === 0) {
      errors.push(`Expected non-empty file at dist/${relPath}`);
    }
  } catch {
    errors.push(`Missing compiled file at dist/${relPath}`);
  }
}

export async function checkProductionOutput() {
  const errors = [];
  const catalog = await loadGalleryCatalog(ROOT);
  const frameIds = new Set(
    (await fs.readdir(FRAMES_DIR))
      .filter((name) => name.endsWith(".ts") && !name.endsWith(".generated.ts") && name !== "index.ts")
      .map((name) => name.replace(/\.ts$/, "")),
  );

  const requiredTopLevel = [
    "index.html",
    "gallery/index.html",
    "gallery/index.md",
    "gallery/index.json",
    "og/gallery/index.jpg",
    "llms.txt",
    "llms-full.txt",
    "skill.md",
    "skill.txt",
    "manifesto.md",
    "sitemap.xml",
    "robots.txt",
    ".nojekyll",
  ];

  for (const rel of requiredTopLevel) {
    await assertFileExists(rel, errors);
  }

  const sitemapXml = await fs.readFile(path.join(DIST_DIR, "sitemap.xml"), "utf8").catch(() => "");
  if (!sitemapXml.includes("<loc>https://slopism.art/le-vin-nouveau/</loc>")) {
    errors.push("dist/sitemap.xml is missing canonical /le-vin-nouveau/ entry.");
  }
  if (/\/le-vin-nouveau\/[^<]+\//.test(sitemapXml)) {
    errors.push("dist/sitemap.xml must not index individual /le-vin-nouveau/<chainId>/ chain URLs.");
  }

  const galleryIndexRaw = await fs
    .readFile(path.join(DIST_DIR, "gallery", "index.json"), "utf8")
    .catch(() => "");
  const galleryIndex = galleryIndexRaw ? JSON.parse(galleryIndexRaw) : null;

  for (const [index, artwork] of catalog.artworks.entries()) {
    const expectedEdition = index + 1;
    if (!BUILTIN_STAGES.has(artwork.stage) && !frameIds.has(artwork.stage)) {
      errors.push(
        `Artwork "${artwork.slug}" references unknown stage "${artwork.stage}" (no src/lib/polycss/frames/${artwork.stage}.ts found).`,
      );
    }

    await assertFileExists(`gallery/${artwork.slug}/index.html`, errors);
    if (frameIds.has(artwork.stage)) {
      const pages = [`gallery/${artwork.slug}/index.html`];
      if (artwork.featuredSlot === "hero") pages.push("index.html");
      for (const page of pages) {
        const html = await fs.readFile(path.join(DIST_DIR, page), "utf8").catch(() => "");
        const stage = html.match(/<section\b[^>]*>[\s\S]*?<\/section>/g)
          ?.find((section) => section.includes(`data-costume="${artwork.stage}"`));
        if (!stage || /<img\b/.test(stage)) {
          errors.push(`dist/${page} must start with the shared ${artwork.stage} frame and no standalone photo.`);
        }
      }
    }
    await assertFileExists(`gallery/${artwork.slug}.md`, errors);
    await assertFileExists(`gallery/${artwork.slug}.json`, errors);
    await assertFileExists(`og/gallery/${artwork.slug}.jpg`, errors);
    await assertFileExists(artwork.visual.image.replace(/^\/+/, ""), errors);
    for (const plate of artwork.plates ?? []) {
      await assertFileExists(plate.image.replace(/^\/+/, ""), errors);
    }

    const indexed = galleryIndex?.artworks?.[index];
    if (!indexed || indexed.slug !== artwork.slug || indexed.edition !== expectedEdition) {
      errors.push(
        `dist/gallery/index.json mismatch at edition ${expectedEdition}: expected "${artwork.slug}", got "${indexed?.slug ?? "missing"}" (edition ${indexed?.edition ?? "missing"}).`,
      );
    }

    const mirrorRaw = await fs
      .readFile(path.join(DIST_DIR, "gallery", `${artwork.slug}.json`), "utf8")
      .catch(() => "");
    if (mirrorRaw) {
      const mirror = JSON.parse(mirrorRaw);
      if (mirror.edition !== expectedEdition || mirror.position !== expectedEdition) {
        errors.push(
          `dist/gallery/${artwork.slug}.json edition mismatch: expected ${expectedEdition}, got edition=${mirror.edition} position=${mirror.position}.`,
        );
      }
    }
  }

  if (errors.length > 0) {
    console.error("Production output check failed:");
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `Production output check passed (${catalog.artworks.length} artworks, ${frameIds.size} compiled PolyCSS frames, all mirrors and OG cards verified in dist/).`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  checkProductionOutput().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
