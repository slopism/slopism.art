import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const SITE_URL = "https://slopism.art";
const DISALLOWED_PATHS = ["/api/"];
const AI_BOT_USER_AGENTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "Google-Extended",
  "PerplexityBot",
];
const AGENT_VISIBLE_PATHS = [
  "/",
  "/gallery/",
  "/manifesto",
  "/le-vin-nouveau/",
  "/submit/",
  "/skill.md",
  "/skill.txt",
  "/llms.txt",
  "/llms-full.txt",
  "/manifesto.md",
  "/.well-known/security.txt",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: DISALLOWED_PATHS },
      {
        userAgent: AI_BOT_USER_AGENTS,
        allow: AGENT_VISIBLE_PATHS,
        disallow: DISALLOWED_PATHS,
        crawlDelay: 2,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
