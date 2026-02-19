"use client";

import { cn } from "@/lib/cn";

type SentenceSpanProps = {
  text: string;
  isHovered: boolean;
  isTyping: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
};

export function SentenceSpan({
  text,
  isHovered,
  isTyping,
  onMouseEnter,
  onMouseLeave,
}: SentenceSpanProps) {
  return (
    <span
      className={cn(
        "rounded-sm px-0.5 -mx-0.5 transition-colors duration-150 cursor-default",
        isHovered && "bg-[rgba(212,168,42,0.07)]",
      )}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {text}
      {isTyping && (
        <span
          className="inline-block w-[1px] h-[0.85em] bg-app-accent/60 ml-[1px] align-middle animate-pulse"
          aria-hidden
        />
      )}
    </span>
  );
}
