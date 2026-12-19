"use client";

import dynamic from "next/dynamic";
import type { Artwork } from "@/lib/gallery";
import { withReferal } from "@/lib/links";
import { hasPolyCostume } from "@/lib/polycss/costumes";
import { CuratorNote } from "./CuratorNote";
import { DiffusionScreen } from "./DiffusionScreen";
import { GalleryTvStage } from "./GalleryTvStage";
import { PolyCostumeStage } from "./PolyCostumeStage";

const TulipStage = dynamic(() => import("./tulips/TulipStage"));

type ArtworkStageProps = {
  artwork: Artwork;
  showScrollCue?: boolean;
  headingLevel?: "h1" | "h2";
};

export function ArtworkStage({
  artwork,
  showScrollCue = false,
  headingLevel = "h2",
}: ArtworkStageProps) {
  if (artwork.stage === "gallery-pinboard") {
    return <TulipStage artwork={artwork} showScrollCue={showScrollCue} headingLevel={headingLevel} />;
  }

  if (artwork.stage === "gallery-tv") {
    return (
      <GalleryTvStage
        artwork={artwork}
        showScrollCue={showScrollCue}
        headingLevel={headingLevel}
      />
    );
  }

  if (hasPolyCostume(artwork.stage)) {
    return (
      <PolyCostumeStage
        artwork={artwork}
        costumeId={artwork.stage}
        showScrollCue={showScrollCue}
        headingLevel={headingLevel}
      />
    );
  }

  return (
    <FullscreenStage
      artwork={artwork}
      showScrollCue={showScrollCue}
      headingLevel={headingLevel}
    />
  );
}

function FullscreenStage({
  artwork,
  showScrollCue = false,
  headingLevel = "h2",
}: ArtworkStageProps) {
  return (
    <section
      aria-label={`${artwork.title} by ${artwork.artist}`}
      className="relative z-10 mt-[3.75rem] h-[calc(100svh-3.75rem)] w-full overflow-hidden bg-app-bg"
    >
      <div className="absolute inset-0">
        <DiffusionScreen
          targetSrc={artwork.visual.image}
          embedUrl={artwork.externalUrl}
          embed={artwork.embed}
          title={`${artwork.title} by ${artwork.artist}`}
          interactive={false}
          tuneNonce={0}
        />
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-app-bg/85 via-app-bg/30 to-transparent"
      />

      <div className="pointer-events-none absolute inset-x-0 top-3 z-40 flex items-start justify-between gap-2 px-3 md:inset-x-auto md:bottom-6 md:left-4 md:top-auto md:z-20 md:px-0">
        <CuratorNote
          artwork={artwork}
          headingLevel={headingLevel}
          placement="corner"
        />
        <a
          href={withReferal(artwork.externalUrl)}
          target="_blank"
          rel="noopener"
          className="pointer-events-auto inline-flex items-center rounded-full border border-app-accent/45 bg-app-bg/90 px-3.5 py-2 font-display text-[0.625rem] font-bold tracking-[0.14em] uppercase text-app-accent backdrop-blur-sm transition-colors hover:border-app-accent hover:text-app-ink md:hidden"
        >
          Enter work &#x2197;
        </a>
      </div>

      {showScrollCue ? (
        <a
          href="#more-works"
          aria-label="Scroll to more works"
          className="pointer-events-auto absolute bottom-5 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-app-border/80 bg-app-bg/80 px-3.5 py-1.5 font-display text-[0.5625rem] tracking-[0.16em] uppercase text-app-muted backdrop-blur-sm transition-colors hover:border-app-accent-dim hover:text-app-ink"
        >
          More works &darr;
        </a>
      ) : null}
    </section>
  );
}
