"use client";

import { cn } from "@/lib/cn";
import { trackEvent } from "@/lib/analytics";
import { withReferal } from "@/lib/links";

const SHARE_URL = withReferal("https://slopism.art/manifesto");

const SHARE_TEXT = encodeURIComponent(
  `I'm a Slopist. The slop is the material, not the product. ${SHARE_URL} #slopism`,
);

const TWEET_URL = `https://twitter.com/intent/tweet?text=${SHARE_TEXT}`;
const BLUESKY_URL = `https://bsky.app/intent/compose?text=${SHARE_TEXT}`;

const buttonClass = cn(
  "inline-flex items-center justify-center rounded-full",
  "font-display text-[0.6875rem] font-normal tracking-[0.06em]",
  "text-app-muted border border-app-border px-5 py-2",
  "hover:text-app-accent hover:border-[rgba(212,168,42,0.3)]",
  "transition-colors",
);

export function DeclareButtons() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-4">
      <a
        href={TWEET_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClass}
        onClick={() => trackEvent("declare_slopist", { platform: "x" })}
      >
        I&apos;m a Slopist &#x2192; 𝕏
      </a>
      <a
        href={BLUESKY_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClass}
        onClick={() => trackEvent("declare_slopist", { platform: "bluesky" })}
      >
        I&apos;m a Slopist &#x2192; Bluesky
      </a>
    </div>
  );
}
