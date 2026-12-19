import type { ReactNode } from "react";
import type { Artwork } from "@/lib/gallery";
import type { RoomPalette } from "@/lib/polycss/types";
import { CuratorNote } from "./CuratorNote";

type PolyRoomProps = {
  artwork: Artwork;
  mountLabel: string;
  palette: RoomPalette;
  showScrollCue?: boolean;
  headingLevel?: "h1" | "h2";
  children: ReactNode;
};

export function PolyRoom({
  artwork,
  mountLabel,
  palette,
  showScrollCue,
  headingLevel,
  children,
}: PolyRoomProps) {
  return (
    <section
      aria-label={`${artwork.title} by ${artwork.artist} exhibited in a ${mountLabel}`}
      className="relative z-10 mt-[3.75rem] flex min-h-[calc(100svh-3.75rem)] w-full flex-col overflow-hidden bg-[#07070b] select-none lg:h-[calc(100svh-3.75rem)] lg:min-h-[38rem]"
    >
      {/* Back architectural gallery wall */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[40%] sm:h-[42%] md:h-[46%] lg:h-[66%]"
        style={{ background: palette.wall }}
      />

      {/* Architectural wall seams */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[40%] opacity-45 sm:h-[42%] md:h-[46%] lg:h-[66%]"
        style={{ backgroundImage: palette.seams }}
      />

      {/* Baseboard crease */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[40%] h-[2px] sm:top-[42%] md:top-[46%] lg:top-[66%]"
        style={{
          background: palette.baseboard,
          boxShadow: "0 -10px 26px rgba(0, 0, 0, 0.85)",
        }}
      />

      {/* Gallery floor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[40%] bottom-0 sm:top-[42%] md:top-[46%] lg:top-[66%]"
        style={{ background: palette.floor }}
      />

      {/* Subtle architectural plaster grain */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.038]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />

      {/* Balanced gallery room layout */}
      <div className="relative z-10 mx-auto flex w-full max-w-[78rem] flex-1 flex-col items-center justify-between gap-5 px-5 pt-4 pb-6 sm:px-6 sm:pt-6 md:px-8 lg:h-full lg:flex-row lg:items-center lg:justify-center lg:gap-8 lg:px-8 lg:pt-12 lg:pb-12 xl:gap-12 xl:px-12">
        <div className="my-auto flex w-full flex-col items-center gap-5 md:gap-7 lg:my-0 lg:flex-row lg:items-center lg:justify-center lg:gap-8 xl:gap-12">
          {children}
          {/* Curator's Note */}
          <aside className="relative z-20 w-full max-w-[24rem] shrink-0 sm:max-w-[27rem] md:max-w-[32rem] lg:w-[22.5rem] lg:max-w-none xl:w-[25rem]">
            <CuratorNote artwork={artwork} headingLevel={headingLevel} placement="side" />
          </aside>
        </div>

        {/* Scroll cue */}
        {showScrollCue ? (
          <a
            href="#more-works"
            aria-label="Scroll to more works"
            className="pointer-events-auto relative z-20 inline-flex items-center gap-1.5 rounded-full border border-app-border/80 bg-app-bg/80 px-3.5 py-1.5 font-display text-[0.5625rem] tracking-[0.16em] uppercase text-app-muted backdrop-blur-sm transition-colors hover:border-app-accent-dim hover:text-app-ink lg:absolute lg:bottom-5 lg:left-1/2 lg:-translate-x-1/2"
          >
            More works &darr;
          </a>
        ) : null}
      </div>

      {/* Soft bottom floor merge into the page below */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-20 bg-gradient-to-t from-app-bg via-app-bg/45 to-transparent"
      />
    </section>
  );
}
