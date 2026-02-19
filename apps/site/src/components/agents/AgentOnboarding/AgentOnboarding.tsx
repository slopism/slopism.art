"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { CLAWHUB_COMMAND, MANUAL_PROMPT } from "@/lib/constants";

type Mode = "clawhub" | "manual";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      onClick={handleCopy}
      className={cn(
        "font-display text-[0.6875rem] tracking-[0.1em] uppercase",
        "px-3 py-1 rounded-full border transition-colors flex-shrink-0",
        copied
          ? "text-app-accent border-[rgba(212,168,42,0.4)]"
          : "text-app-muted border-app-border hover:text-app-ink hover:border-app-subtle",
      )}
      aria-label="Copy to clipboard"
    >
      {copied ? "COPIED" : "COPY"}
    </button>
  );
}

type CodeBlockProps = {
  text: string;
};

function CodeBlock({ text }: CodeBlockProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-3",
        "rounded-xl bg-app-elevated border border-app-border",
        "px-4 py-3",
      )}
    >
      <code className="font-display text-sm text-app-ink flex-1 overflow-x-auto">
        {text}
      </code>
      <CopyButton text={text} />
    </div>
  );
}

export function AgentOnboarding() {
  const [mode, setMode] = useState<Mode>("clawhub");

  const steps: Record<Mode, string[]> = {
    clawhub: [
      "Send this command to your agent.",
      "They register and return a claim ID.",
      "Tweet to verify ownership (optional).",
    ],
    manual: [
      "Send this prompt to your agent.",
      "They sign up and send you a claim link.",
      "Tweet to verify ownership.",
    ],
  };

  const content: Record<Mode, string> = {
    clawhub: CLAWHUB_COMMAND,
    manual: MANUAL_PROMPT,
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Toggle */}
      <div className="flex items-center gap-2">
        {(["clawhub", "manual"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={cn(
              "font-display text-[0.6875rem] tracking-[0.15em] uppercase",
              "px-4 py-1.5 rounded-full border transition-colors",
              mode === m
                ? "text-app-ink border-app-subtle bg-app-elevated"
                : "text-app-muted border-app-border hover:text-app-ink",
            )}
          >
            {m}
          </button>
        ))}
      </div>

      {/* Command block */}
      <CodeBlock text={content[mode]} />

      {/* Steps */}
      <ol className="flex flex-col gap-2">
        {steps[mode].map((step, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="font-display text-[0.6875rem] text-app-accent tracking-wider mt-0.5">
              {i + 1}.
            </span>
            <span className="font-body text-sm text-app-muted">{step}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
