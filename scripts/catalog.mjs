import fs from "node:fs/promises";
import path from "node:path";

/**
 * Deterministic gallery ordering:
 * 1. Explicit numeric `order` (ascending) for curated founding/early slots
 * 2. `addedAt` ISO date (ascending)
 * 3. `slug` (lexicographical)
 */
export function compareArtworks(a, b) {
  const orderA = typeof a.order === "number" ? a.order : Number.POSITIVE_INFINITY;
  const orderB = typeof b.order === "number" ? b.order : Number.POSITIVE_INFINITY;
  if (orderA !== orderB) return orderA - orderB;

  const dateCompare = String(a.addedAt ?? "").localeCompare(String(b.addedAt ?? ""));
  if (dateCompare !== 0) return dateCompare;

  return String(a.slug ?? "").localeCompare(String(b.slug ?? ""));
}

/**
 * Load the compiled gallery catalog from `content/gallery.json` plus every
 * standalone artwork entry in `content/artworks/*.json`.
 */
export async function loadGalleryCatalog(root) {
  const contentDir = path.join(root, "content");
  const galleryMeta = JSON.parse(
    await fs.readFile(path.join(contentDir, "gallery.json"), "utf8"),
  );
  const artworksDir = path.join(contentDir, "artworks");
  const entries = (await fs.readdir(artworksDir))
    .filter((name) => name.endsWith(".json"))
    .sort();

  const artworks = [];
  const seenSlugs = new Set();

  for (const fileName of entries) {
    const filePath = path.join(artworksDir, fileName);
    const artwork = JSON.parse(await fs.readFile(filePath, "utf8"));
    const expectedSlug = fileName.replace(/\.json$/, "");
    if (artwork.slug !== expectedSlug) {
      throw new Error(
        `Artwork slug mismatch in content/artworks/${fileName}: expected "${expectedSlug}", got "${artwork.slug}".`,
      );
    }
    if (seenSlugs.has(artwork.slug)) {
      throw new Error(`Duplicate artwork slug "${artwork.slug}" in content/artworks/.`);
    }
    seenSlugs.add(artwork.slug);
    artworks.push(artwork);
  }

  artworks.sort(compareArtworks);

  const latestAddedAt = artworks
    .map((artwork) => String(artwork.addedAt ?? ""))
    .filter(Boolean)
    .sort()
    .at(-1);

  return {
    meta: {
      ...galleryMeta.meta,
      updatedAt:
        latestAddedAt && latestAddedAt > String(galleryMeta.meta?.updatedAt ?? "")
          ? latestAddedAt
          : galleryMeta.meta?.updatedAt,
    },
    foundingWorks: [...(galleryMeta.foundingWorks ?? [])].sort((a, b) => a.order - b.order),
    artworks,
  };
}
