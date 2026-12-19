"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Artwork } from "@/lib/gallery";
import { flowers } from "@/lib/polycss/tulips/model";
import { mountTulips, type FlowerCache, type View } from "@/lib/polycss/tulips/scene";
import { PolyRoom } from "../PolyRoom";
import "./tulips.css";

const palette = {
  wall: [
    "radial-gradient(ellipse 50% 80% at 46% 0%, rgba(255, 244, 228, 0.12) 0%, rgba(214, 60, 70, 0.05) 40%, transparent 74%)",
    "radial-gradient(ellipse 70% 62% at 46% 56%, rgba(120, 118, 128, 0.12) 0%, transparent 72%)",
    "linear-gradient(180deg, #121216 0%, #0d0d10 70%, #09090c 100%)",
  ].join(", "),
  seams:
    "linear-gradient(90deg, transparent 0%, transparent calc(20% - 1px), rgba(240,236,228,0.03) 20%, transparent calc(20% + 1px), transparent calc(80% - 1px), rgba(240,236,228,0.03) 80%, transparent calc(80% + 1px))",
  baseboard:
    "linear-gradient(90deg, transparent 0%, rgba(240,236,228,0.05) 20%, rgba(216,38,47,0.1) 50%, rgba(240,236,228,0.05) 80%, transparent 100%)",
  floor: [
    "radial-gradient(ellipse 54% 46% at 46% 14%, rgba(255, 244, 228, 0.09) 0%, transparent 76%)",
    "linear-gradient(180deg, #121215 0%, #0d0d10 48%, #0a0a0d 100%)",
  ].join(", "),
};
const views = [
  ["original", "Original"],
  ["frame", "3D frame"],
  ["wall", "Six cards"],
  ["one", "Close-up"],
] as const;

type Props = {
  artwork: Artwork;
  showScrollCue?: boolean;
  headingLevel?: "h1" | "h2";
};

export default function TulipStage({ artwork, showScrollCue, headingLevel }: Props) {
  const [mode, setMode] = useState<View | "original">("frame");
  const [index, setIndex] = useState(1);
  const [photo, setPhoto] = useState(0);
  const [cache] = useState<FlowerCache>(() => new Map());
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof mountTulips> | null>(null);
  const plates = artwork.plates ?? [];
  const original = plates[photo] ?? artwork.visual;
  useLayoutEffect(() => {
    if (mode === "original" || !host.current) return;
    const instance = mountTulips(host.current, artwork, mode, index, cache);
    scene.current = instance;
    return () => {
      instance.destroy();
      scene.current = null;
    };
  }, [mode, index, artwork, cache]);

  return (
    <PolyRoom
      artwork={artwork}
      palette={palette}
      mountLabel="3D tulip frame"
      showScrollCue={showScrollCue}
      headingLevel={headingLevel}
    >
      <div className="relative flex w-full max-w-[42rem] min-w-0 flex-col items-center lg:max-w-none lg:flex-1">
        <div
          role="group"
          aria-label="Tulip views"
          className="mb-3 flex flex-wrap items-center justify-center gap-1"
        >
          {views.map(([key, label]) => (
            <button
              type="button"
              key={key}
              data-mode={key}
              aria-pressed={mode === key}
              onClick={() => (mode === key ? scene.current?.reset() : setMode(key))}
              className="cursor-pointer rounded border border-app-border bg-app-bg/75 px-1.5 py-2 font-display text-[0.625rem] text-app-ink transition-colors hover:border-app-accent-dim aria-pressed:border-app-accent-dim aria-pressed:bg-app-accent/10 aria-pressed:text-app-accent sm:px-3 sm:text-[0.6875rem]"
            >
              {label}
            </button>
          ))}
        </div>
        <div className="tulip-mount" data-layout={mode}>
          {mode !== "original" && (
            <div
              ref={host}
              className="tulip-scene"
              role="group"
              tabIndex={0}
              aria-label="Sculpted tulips. Drag or use arrow keys to turn. Double-click or press Home to reset."
            />
          )}
          {(mode === "original" || mode === "frame") && (
            <img
              className="tulip-photo"
              src={mode === "original" ? original.image : artwork.visual.image}
              alt={mode === "original" ? original.caption : artwork.visual.caption}
              fetchPriority="high"
            />
          )}
        </div>
        <div className="mt-2 flex min-h-8 flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center font-display text-[0.625rem] text-app-muted sm:text-[0.6875rem]">
          <span aria-live="polite">
            {mode === "original"
              ? artwork.artist + " · " + original.caption
              : mode === "one"
                ? flowers[index].name + " · " + flowers[index].note
                : "Slopism 3D frame · Drag to turn"}
          </span>
          {(mode === "one" || (mode === "original" && plates.length > 1)) && (
            <button
              type="button"
              className="cursor-pointer py-2 text-app-accent hover:text-app-ink"
              onClick={() =>
                mode === "original"
                  ? setPhoto((photo + 1) % plates.length)
                  : setIndex((index + 1) % flowers.length)
              }
            >
              {mode === "one" ? "Next flower" : "Next photo"} &rarr;
            </button>
          )}
        </div>
      </div>
    </PolyRoom>
  );
}
