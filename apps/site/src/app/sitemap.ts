import type { MetadataRoute } from "next";
import {
  LLMS_FULL_URL,
  LLMS_URL,
  MANIFESTO_MARKDOWN_URL,
  MANIFESTO_URL,
  SITE_URL,
} from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date().toISOString();

  return [
    { url: SITE_URL, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    {
      url: MANIFESTO_URL,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: LLMS_URL,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.5,
    },
    {
      url: LLMS_FULL_URL,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/skill.md`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.6,
    },
    {
      url: `${SITE_URL}/skill.json`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/heartbeat.md`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.4,
    },
    {
      url: MANIFESTO_MARKDOWN_URL,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/.well-known/security.txt`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.2,
    },
  ];
}
