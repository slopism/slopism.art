import type { MetadataRoute } from "next";
import { getFrozenChainEntries } from "@/lib/frozenChains";
import {
  getArtworkHref,
  getArtworkJsonHref,
  getArtworkMarkdownHref,
  getArtworks,
} from "@/lib/gallery";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://slopism.art";
  const now = new Date().toISOString();
  const chainEntries = getFrozenChainEntries();
  const artworks = getArtworks();

  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "weekly", priority: 1.0 },
    {
      url: `${base}/gallery/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: `${base}/manifesto/`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${base}/le-vin-nouveau/`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.85,
    },
    {
      url: `${base}/submit/`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.75,
    },
    ...artworks.flatMap((artwork) => [
      {
        url: `${base}${getArtworkHref(artwork.slug)}`,
        lastModified: artwork.addedAt || now,
        changeFrequency: "monthly" as const,
        priority: 0.85,
      },
      {
        url: `${base}${getArtworkMarkdownHref(artwork.slug)}`,
        lastModified: artwork.addedAt || now,
        changeFrequency: "monthly" as const,
        priority: 0.6,
      },
      {
        url: `${base}${getArtworkJsonHref(artwork.slug)}`,
        lastModified: artwork.addedAt || now,
        changeFrequency: "monthly" as const,
        priority: 0.5,
      },
    ]),
    {
      url: `${base}/gallery/index.md`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${base}/gallery/index.json`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.6,
    },
    {
      url: `${base}/skill.md`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${base}/skill.txt`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.5,
    },
    {
      url: `${base}/llms.txt`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${base}/llms-full.txt`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.6,
    },
    {
      url: `${base}/manifesto.md`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    ...chainEntries.map((entry) => ({
      url: `${base}/le-vin-nouveau/${entry.slug}/`,
      lastModified: now,
      changeFrequency: "yearly" as const,
      priority: 0.65,
    })),
    {
      url: `${base}/.well-known/security.txt`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.2,
    },
  ];
}
