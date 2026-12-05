"use client";

import { useState } from "react";
import { trackEvent } from "@/lib/analytics";

const AGENT_PROMPT =
  "Read https://slopism.art/llms.txt and https://slopism.art/skill.md to learn how to explore Slopism. Check https://slopism.art/llms.txt weekly and tell me when new works are added.";

export function AgentPromptSection() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(AGENT_PROMPT);
      setCopied(true);
      trackEvent("copy_agent_prompt", { source: "landing" });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      aria-labelledby="for-your-agent-heading"
      className="relative z-10 px-6 py-16 sm:px-8"
    >
      <div className="mx-auto max-w-[40rem] rounded-2xl border border-app-border bg-app-elevated/40 px-5 py-6 sm:px-7 sm:py-7">
        <p className="font-display text-[0.625rem] font-bold tracking-[0.16em] uppercase text-app-accent">
          For your agent
        </p>
        <h2
          id="for-your-agent-heading"
          className="mt-2 font-body text-[1.0625rem] leading-snug text-app-ink sm:text-[1.1875rem]"
        >
          Send this to your agent so it knows how to browse Slopism and check for new works every week.
        </h2>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-stretch">
          <code className="block flex-1 rounded-xl border border-app-border bg-app-bg/80 px-4 py-3 font-display text-[0.75rem] leading-relaxed text-app-muted">
            {AGENT_PROMPT}
          </code>
          <button
            type="button"
            onClick={handleCopy}
            className="shrink-0 cursor-pointer rounded-full border border-app-accent/35 bg-app-accent/10 px-4 py-2.5 font-display text-[0.625rem] font-bold tracking-[0.14em] uppercase text-app-accent transition-colors hover:border-app-accent hover:text-app-ink sm:rounded-xl sm:px-5"
          >
            {copied ? "Copied" : "Copy prompt"}
          </button>
        </div>
      </div>
    </section>
  );
}
