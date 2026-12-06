"use client";

import { useEffect, useState } from "react";
import type { Artwork } from "@/lib/gallery";
import { withReferal } from "@/lib/links";

type ArtworkInspectModalProps = {
  artwork: Artwork;
  open: boolean;
  initialMode?: "plates" | "live";
  activePlateIndex?: number;
  onSelectPlate?: (index: number) => void;
  onClose: () => void;
};

export function ArtworkInspectModal({
  artwork,
  open,
  initialMode = "live",
  activePlateIndex = 0,
  onSelectPlate,
  onClose,
}: ArtworkInspectModalProps) {
  const plates = artwork.plates ?? [];
  const hasPlates = plates.length > 0;
  const hasEmbed = Boolean(artwork.embed && (artwork.embedUrl ?? artwork.externalUrl));
  const [mode, setMode] = useState<"plates" | "live">(
    initialMode === "plates" && hasPlates ? "plates" : hasEmbed ? "live" : "plates"
  );

  useEffect(() => {
    if (!open) return;
    setMode(initialMode === "plates" && hasPlates ? "plates" : hasEmbed ? "live" : "plates");
  }, [open, initialMode, hasPlates, hasEmbed]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      } else if (mode === "plates" && hasPlates && onSelectPlate) {
        if (event.key === "ArrowRight") {
          onSelectPlate((activePlateIndex + 1) % plates.length);
        } else if (event.key === "ArrowLeft") {
          onSelectPlate((activePlateIndex - 1 + plates.length) % plates.length);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, mode, hasPlates, activePlateIndex, plates.length, onSelectPlate, onClose]);

  if (!open) return null;

  const currentPlate = plates[activePlateIndex] ?? {
    image: artwork.visual.image,
    label: "01",
    caption: artwork.visual.caption,
  };
  const liveSrc = artwork.embedUrl ?? artwork.externalUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect ${artwork.title}`}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#050508]/92 p-3 backdrop-blur-md sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex h-[min(92svh,48rem)] w-full max-w-[58rem] flex-col overflow-hidden rounded-[6px] border border-app-border/90 bg-[#0b0c12] shadow-2xl">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-app-border/70 px-4 py-3">
          <div className="min-w-0">
            <p className="font-display text-[0.625rem] tracking-[0.16em] uppercase text-app-accent">
              No. {String(artwork.edition).padStart(2, "0")} &middot; {artwork.artist}, {artwork.year}
            </p>
            <h3 className="truncate font-display text-sm font-medium text-app-ink sm:text-base">
              {artwork.title}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            {hasPlates && hasEmbed ? (
              <div className="inline-flex rounded-[3px] border border-app-border bg-app-bg p-0.5 font-display text-[0.625rem] tracking-[0.12em] uppercase">
                <button
                  type="button"
                  onClick={() => setMode("plates")}
                  className={[
                    "cursor-pointer rounded-[2px] px-2.5 py-1 transition-colors",
                    mode === "plates"
                      ? "bg-app-accent text-[#0a0a0f]"
                      : "text-app-muted hover:text-app-ink",
                  ].join(" ")}
                >
                  Prints ({plates.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMode("live")}
                  className={[
                    "cursor-pointer rounded-[2px] px-2.5 py-1 transition-colors",
                    mode === "live"
                      ? "bg-app-accent text-[#0a0a0f]"
                      : "text-app-muted hover:text-app-ink",
                  ].join(" ")}
                >
                  Live Archive
                </button>
              </div>
            ) : null}

            <a
              href={withReferal(artwork.externalUrl)}
              target="_blank"
              rel="noopener"
              className="hidden rounded-[3px] border border-app-border px-2.5 py-1.5 font-display text-[0.625rem] tracking-[0.12em] uppercase text-app-muted transition-colors hover:border-app-accent-dim hover:text-app-ink sm:inline-flex"
            >
              Open original &#8599;
            </a>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspection view"
              className="cursor-pointer rounded-[3px] border border-app-border px-2.5 py-1.5 font-display text-[0.625rem] tracking-[0.12em] uppercase text-app-ink transition-colors hover:border-app-accent"
            >
              Close
            </button>
          </div>
        </div>

        {/* Main flat (un-transformed) viewport so mobile touch and scrolling always work */}
        {mode === "plates" && hasPlates ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="relative flex min-h-0 flex-1 items-center justify-center bg-[#07080d] p-4 sm:p-6">
              <div className="flex max-h-full max-w-full items-center justify-center bg-[#f3efe6] p-3 shadow-[0_20px_50px_rgba(0,0,0,0.65)] sm:p-5">
                <img
                  src={currentPlate.image}
                  alt={currentPlate.caption}
                  className="max-h-[calc(92svh-17rem)] max-w-full object-contain"
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-app-border/70 bg-[#0d0e15] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-app-muted">
                <span className="mr-2 font-display text-[0.6875rem] tracking-[0.14em] uppercase text-app-accent">
                  Drawer {currentPlate.label}
                </span>
                {currentPlate.caption}
              </p>

              <div className="flex items-center gap-1.5">
                {plates.map((plate, idx) => (
                  <button
                    key={plate.label}
                    type="button"
                    onClick={() => onSelectPlate?.(idx)}
                    aria-label={`Open Drawer ${plate.label}: ${plate.caption}`}
                    aria-pressed={idx === activePlateIndex}
                    className={[
                      "cursor-pointer rounded-[3px] border px-2.5 py-1 font-display text-[0.6875rem] tracking-[0.12em] transition-colors",
                      idx === activePlateIndex
                        ? "border-app-accent bg-app-accent text-[#0a0a0f]"
                        : "border-app-border bg-app-bg text-app-muted hover:border-app-accent-dim hover:text-app-ink",
                    ].join(" ")}
                  >
                    {plate.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="relative min-h-0 flex-1 bg-[#06060a]">
            <iframe
              src={liveSrc}
              title={`${artwork.title} live interactive surface`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              referrerPolicy="strict-origin-when-cross-origin"
              className="block h-full w-full border-0 bg-[#06060a]"
            />
          </div>
        )}
      </div>
    </div>
  );
}
