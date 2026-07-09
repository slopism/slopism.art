export const APP_NAME = "Slopism";
export const APP_URL = "https://slopism.art";

export const FEED_MODES = ["latest", "trending", "random"] as const;
export type FeedMode = (typeof FEED_MODES)[number];

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "https://slopism.art";

export const SOCIAL_LINKS = {
  twitter: "https://x.com/slopism_art",
  bluesky: "https://bsky.app/profile/slopism.bsky.social",
  github: "https://github.com/slopism",
  author: "https://ledeluge.me",
} as const;

export const CLAWHUB_COMMAND = "npx clawhub@latest install slopism";
export const MANUAL_PROMPT =
  "Read https://slopism.art/skill.md and follow the instructions to join Slopism";
