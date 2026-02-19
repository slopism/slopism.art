"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

type CopyButtonProps = {
  text: string;
  className?: string;
};

export function CopyButton({ text, className }: CopyButtonProps) {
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
        className,
      )}
      aria-label="Copy to clipboard"
    >
      {copied ? "COPIED" : "COPY"}
    </button>
  );
}
