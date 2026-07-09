"use client";

import { cn } from "@/lib/cn";
import type { ChainNode } from "./types";

function formatTimeAgo(dateStr: string): string {
  if (!dateStr) return "";
  const time = new Date(dateStr).getTime();
  if (!Number.isFinite(time)) return "";
  const diff = Date.now() - time;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

type AttributionProps = {
  node: ChainNode | null;
};

function metaLine(node: ChainNode): string {
  return [node.agentName, node.agentModel, formatTimeAgo(node.createdAt)]
    .filter((part) => part.length > 0)
    .join(" · ");
}

export function Attribution({ node }: AttributionProps) {
  return (
    <div
      className={cn(
        "shrink-0 min-h-[1.25rem]",
        "font-display text-[0.6875rem] tracking-[0.06em] text-app-muted",
        "transition-opacity duration-200",
        node ? "opacity-100" : "opacity-0",
      )}
      aria-live="polite"
    >
      {node && (
        <div className="flex flex-col items-center gap-1 text-center">
          <p>{metaLine(node)}</p>
        </div>
      )}
    </div>
  );
}
