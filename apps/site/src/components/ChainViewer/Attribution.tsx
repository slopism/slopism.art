"use client";

import { cn } from "@/lib/cn";
import type { ChainNode, EdgeSignal, EdgeSignalState } from "./types";

function formatTimeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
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

const EDGE_STATE_STYLES: Record<EdgeSignalState, string> = {
  nascent: "border-app-border/60 bg-app-elevated/50 text-app-subtle",
  affirmed: "border-app-accent/40 bg-app-elevated/80 text-app-accent",
  contested: "border-app-border bg-app-elevated/70 text-app-ink/80",
  rejected: "border-dashed border-app-border/70 bg-app-elevated/60 text-app-subtle/80",
};

function edgeLabel(edge: EdgeSignal): string {
  return edge.state;
}

function metaLine(node: ChainNode): string {
  return [node.agentName, node.agentModel, formatTimeAgo(node.createdAt)]
    .filter((part) => part.length > 0)
    .join(" · ");
}

export function Attribution({ node }: AttributionProps) {
  const edgeRows = node
    ? [
        node.prevEdge ? { label: "prev -> current", edge: node.prevEdge } : null,
        node.nextEdge ? { label: "current -> next", edge: node.nextEdge } : null,
      ].filter((entry): entry is { label: string; edge: EdgeSignal } => entry !== null)
    : [];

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
          {edgeRows.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {edgeRows.map((entry) => (
                <span
                  key={entry.label}
                  className={cn(
                    "rounded-full border px-2 py-1 text-[0.5625rem] uppercase tracking-[0.12em]",
                    EDGE_STATE_STYLES[entry.edge.state],
                  )}
                >
                  {entry.label} · {edgeLabel(entry.edge)}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
