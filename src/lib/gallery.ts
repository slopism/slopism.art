import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const RelatedLinkSchema = z.object({
  label: z.string().min(1),
  url: z.string().url(),
});

const ArtworkVisualSchema = z.object({
  image: z.string().min(1),
  caption: z.string().min(1),
});

export const FoundingWorkSchema = z.object({
  order: z.number().int().positive(),
  slug: z.string().min(1),
  kind: z.enum(["manifesto", "house-work"]),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  artist: z.string().min(1),
  year: z.string().min(1),
  medium: z.string().min(1),
  href: z.string().min(1),
  markdownHref: z.string().min(1),
  image: z.string().min(1),
  curatorNote: z.string().min(1),
});

export const ArtworkSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  artist: z.string().min(1),
  artistUrl: z.string().url().optional(),
  year: z.string().min(1),
  medium: z.string().min(1),
  tools: z.array(z.string().min(1)).default([]),
  externalUrl: z.string().url(),
  embed: z.boolean().default(false),
  stage: z
    .enum(["gallery-tv", "gallery-frame", "gallery-wall", "gallery-monolith", "fullscreen"])
    .default("gallery-frame"),
  featuredSlot: z.enum(["hero", "secondary"]).nullable().default(null),
  addedAt: z.string().min(1),
  summary: z.string().min(1),
  curatorNote: z.array(z.string().min(1)).min(1),
  highlights: z.array(z.string().min(1)).default([]),
  relatedLinks: z.array(RelatedLinkSchema).default([]),
  visual: ArtworkVisualSchema,
});

export const GalleryCatalogSchema = z.object({
  meta: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    updatedAt: z.string().min(1),
  }),
  foundingWorks: z.array(FoundingWorkSchema),
  artworks: z.array(ArtworkSchema),
});

export type FoundingWork = z.infer<typeof FoundingWorkSchema>;
export type Artwork = z.infer<typeof ArtworkSchema>;
export type GalleryCatalog = z.infer<typeof GalleryCatalogSchema>;

let cachedCatalog: GalleryCatalog | null = null;

export function getGalleryCatalog(): GalleryCatalog {
  if (cachedCatalog) return cachedCatalog;
  const filePath = path.join(process.cwd(), "content", "artworks.json");
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  cachedCatalog = GalleryCatalogSchema.parse(raw);
  return cachedCatalog;
}

export function getFoundingWorks(): FoundingWork[] {
  return [...getGalleryCatalog().foundingWorks].sort((a, b) => a.order - b.order);
}

export function getArtworks(): Artwork[] {
  return getGalleryCatalog().artworks;
}

export function getArtworkBySlug(slug: string): Artwork | null {
  return getArtworks().find((artwork) => artwork.slug === slug) ?? null;
}

export function getHeroArtwork(): Artwork {
  const artworks = getArtworks();
  return artworks.find((artwork) => artwork.featuredSlot === "hero") ?? artworks[0];
}

export function getSecondaryArtworks(limit = 3): Artwork[] {
  const hero = getHeroArtwork();
  const secondary = getArtworks().filter(
    (artwork) => artwork.slug !== hero.slug && artwork.featuredSlot === "secondary",
  );
  if (secondary.length >= limit) return secondary.slice(0, limit);
  const rest = getArtworks().filter(
    (artwork) => artwork.slug !== hero.slug && !secondary.some((item) => item.slug === artwork.slug),
  );
  return [...secondary, ...rest].slice(0, limit);
}

export function getAdjacentArtworks(slug: string): {
  prev: Artwork | null;
  next: Artwork | null;
} {
  const artworks = getArtworks();
  const index = artworks.findIndex((artwork) => artwork.slug === slug);
  if (index === -1) return { prev: null, next: null };
  return {
    prev: index > 0 ? artworks[index - 1] : null,
    next: index < artworks.length - 1 ? artworks[index + 1] : null,
  };
}

export function getArtworkHref(slug: string): string {
  return `/gallery/${slug}/`;
}

export function getArtworkMarkdownHref(slug: string): string {
  return `/gallery/${slug}.md`;
}

export function getArtworkJsonHref(slug: string): string {
  return `/gallery/${slug}.json`;
}

export function getArtworkOgImage(slug: string): string {
  return `/og/gallery/${slug}.jpg`;
}
