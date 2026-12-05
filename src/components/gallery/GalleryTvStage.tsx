"use client";

import type { Artwork } from "@/lib/gallery";
import { trackEvent } from "@/lib/analytics";
import { withReferal } from "@/lib/links";
import { DiffusionScreen } from "./DiffusionScreen";
import { GalleryRoomShell } from "./GalleryRoomShell";

type GalleryTvStageProps = {
  artwork: Artwork;
  showScrollCue?: boolean;
  headingLevel?: "h1" | "h2";
};

export function GalleryTvStage({
  artwork,
  showScrollCue = false,
  headingLevel = "h2",
}: GalleryTvStageProps) {
  return (
    <GalleryRoomShell
      artwork={artwork}
      mountKey="gallery-tv"
      mountLabel="3D broadcast monitor"
      orbitCue="Drag frame to orbit"
      roomTheme="museum"
      defaultYaw={21}
      defaultPitch={-5}
      showScrollCue={showScrollCue}
      headingLevel={headingLevel}
      renderRig={({ signal, tuneNonce, onTune, onStatusChange }) => (
        <div
          className="relative flex w-[min(78vw,345px)] flex-col items-center [--tv-depth:132px] [--tv-half-depth:66px] sm:w-[385px] sm:[--tv-depth:156px] sm:[--tv-half-depth:78px] md:w-[455px] md:[--tv-depth:184px] md:[--tv-half-depth:92px] lg:w-[min(46vw,500px)] lg:[--tv-depth:208px] lg:[--tv-half-depth:104px] xl:w-[545px] xl:[--tv-depth:224px] xl:[--tv-half-depth:112px]"
          style={{ transformStyle: "preserve-3d" }}
        >
          {/* STUDIO CRT MONITOR CHASSIS */}
          <div
            className="relative w-full"
            style={{ aspectRatio: "16 / 12.6", transformStyle: "preserve-3d" }}
          >
            {/* Warm ambient screen-glow halo behind the cabinet */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-8 rounded-3xl"
              style={{
                transform: "translateZ(calc(var(--tv-half-depth) * -1 - 24px))",
                background:
                  "radial-gradient(ellipse 65% 60% at 50% 48%, rgba(212, 168, 42, 0.14) 0%, rgba(140, 107, 245, 0.07) 45%, transparent 75%)",
                filter: "blur(26px)",
              }}
            />

            {/* FRONT FACE (flat 2D panel so interactive iframes keep crisp hit-testing) */}
            <div
              className="absolute inset-0 flex flex-col justify-between rounded-[14px] p-3 sm:p-4"
              style={{
                transform: "translateZ(var(--tv-half-depth))",
                background:
                  "linear-gradient(155deg, #262934 0%, #191b23 48%, #12141a 100%)",
                boxShadow: [
                  "inset 0 1px 0 rgba(255,255,255,0.14)",
                  "inset 1px 0 0 rgba(255,255,255,0.08)",
                  "inset 0 -2px 4px rgba(0,0,0,0.7)",
                  "0 18px 40px rgba(0,0,0,0.55)",
                ].join(", "),
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              {/* Top bezel status strip */}
              <div className="mb-1.5 flex items-center justify-between px-1 sm:mb-2">
                <div className="flex items-center gap-2">
                  <span className="h-[3px] w-4 rounded-full bg-white/10 sm:w-5" />
                  <span className="font-display text-[0.5rem] tracking-[0.2em] uppercase text-app-subtle/80">
                    <a
                      href={withReferal("https://polycss.com/")}
                      target="_blank"
                      rel="noopener"
                      onClick={() =>
                        trackEvent("click_polycss", { artwork: artwork.slug, mount: "gallery-tv" })
                      }
                      className="cursor-pointer transition-colors hover:text-app-accent"
                    >
                      POLYCSS
                    </a>{" "}
                    &middot; STUDIO CRT
                  </span>
                </div>
                <span className="font-display text-[0.5rem] tracking-[0.16em] uppercase text-app-subtle/75">
                  {signal.locked
                    ? "LOCKED · LIVE"
                    : `CONVERGING ${String(signal.step).padStart(2, "0")}/${signal.totalSteps}`}
                </span>
              </div>

              {/* RECESSED CRT SCREEN BAY */}
              <div
                className="relative flex-1 overflow-hidden rounded-[9px] bg-[#040407] p-[4px] sm:p-[6px]"
                style={{
                  boxShadow: [
                    "inset 0 6px 18px rgba(0,0,0,0.95)",
                    "inset 0 0 0 1px rgba(0,0,0,0.9)",
                    "0 1px 0 rgba(255,255,255,0.09)",
                  ].join(", "),
                  background:
                    "linear-gradient(180deg, #0b0c10 0%, #050508 55%, #12131a 100%)",
                }}
              >
                <div
                  data-crt-screen="true"
                  className="relative h-full w-full cursor-auto overflow-hidden rounded-[6px] ring-1 ring-black/90"
                >
                  <DiffusionScreen
                    targetSrc={artwork.visual.image}
                    embedUrl={artwork.externalUrl}
                    embed={artwork.embed}
                    title={`${artwork.title} by ${artwork.artist}`}
                    interactive={artwork.embed}
                    tuneNonce={tuneNonce}
                    surface="crt"
                    onStatusChange={onStatusChange}
                  />
                </div>
              </div>

              {/* HARDWARE BROADCAST CONTROL CHIN */}
              <div className="mt-2.5 flex items-center justify-between gap-3 px-1 sm:mt-3">
                <div className="flex items-center gap-2">
                  <span className="font-display text-[0.625rem] font-bold tracking-[0.22em] text-app-accent/90">
                    SLOPISM
                  </span>
                  <span className="hidden font-display text-[0.5rem] tracking-[0.16em] uppercase text-app-subtle sm:inline">
                    PVM-01
                  </span>
                </div>

                <div
                  aria-hidden="true"
                  className="hidden h-3 flex-1 max-w-[9rem] rounded-sm opacity-45 sm:block"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(90deg, rgba(0,0,0,0.9) 0px, rgba(0,0,0,0.9) 2px, transparent 2px, transparent 5px)",
                    boxShadow: "inset 0 1px 2px rgba(0,0,0,0.8)",
                  }}
                />

                <div className="flex items-center gap-2.5">
                  <div className="hidden items-center gap-1.5 sm:flex" aria-hidden="true">
                    {["BRT", "CNT", "PHA"].map((dial) => (
                      <span
                        key={dial}
                        className="h-3 w-3 rounded-full border border-white/10"
                        style={{
                          background:
                            "radial-gradient(circle at 32% 30%, #3a3d4c 0%, #15171e 72%)",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.85)",
                        }}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={onTune}
                    title="Replay noise-to-signal convergence"
                    className="cursor-pointer rounded border border-white/10 bg-[#121319] px-2 py-0.5 font-display text-[0.5rem] tracking-[0.14em] uppercase text-app-muted transition-colors hover:border-app-accent/50 hover:text-app-accent"
                    style={{
                      boxShadow:
                        "inset 0 1px 0 rgba(255,255,255,0.06), 0 1px 2px rgba(0,0,0,0.7)",
                    }}
                  >
                    Tune
                  </button>

                  <span
                    aria-label={signal.locked ? "Signal locked" : "Converging signal"}
                    className={[
                      "h-2 w-2 rounded-full transition-all duration-300",
                      signal.locked ? "bg-app-accent" : "bg-app-accent/70 animate-pulse",
                    ].join(" ")}
                    style={{
                      boxShadow: signal.locked
                        ? "0 0 8px rgba(212,168,42,0.85), 0 0 16px rgba(212,168,42,0.4)"
                        : "0 0 6px rgba(212,168,42,0.45)",
                    }}
                  />
                </div>
              </div>
            </div>

            {/* TOP FACE */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 w-full rounded-sm"
              style={{
                height: "var(--tv-depth)",
                transformOrigin: "top center",
                transform: "translateZ(var(--tv-half-depth)) rotateX(-90deg)",
                background:
                  "linear-gradient(180deg, #363946 0%, #242733 42%, #151720 100%)",
                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.18)",
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              <div
                className="mx-auto mt-7 h-10 w-[74%] opacity-50 md:mt-9 md:h-14 lg:mt-10 lg:h-16"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(90deg, rgba(0,0,0,0.95) 0px, rgba(0,0,0,0.95) 3px, transparent 3px, transparent 9px)",
                }}
              />
            </div>

            {/* RIGHT SIDE FACE */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-0 flex h-full flex-col justify-between p-4 lg:p-6"
              style={{
                width: "var(--tv-depth)",
                transformOrigin: "right center",
                transform: "translateZ(var(--tv-half-depth)) rotateY(-90deg)",
                background:
                  "linear-gradient(90deg, #272a36 0%, #1a1c26 48%, #10121a 100%)",
                boxShadow: "inset 1px 0 0 rgba(255,255,255,0.12)",
                border: "1px solid rgba(255,255,255,0.07)",
              }}
            >
              <div
                className="mx-auto mt-5 h-[46%] w-[72%] opacity-60 lg:mt-8"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(180deg, rgba(0,0,0,0.92) 0px, rgba(0,0,0,0.92) 3px, transparent 3px, transparent 9px)",
                }}
              />
              <div
                className="mx-auto mb-3 h-6 w-[44%] rounded-md border border-white/10 lg:mb-6 lg:h-8"
                style={{
                  background: "linear-gradient(180deg, #0b0c12 0%, #181a24 100%)",
                  boxShadow: "inset 0 3px 8px rgba(0,0,0,0.9)",
                }}
              />
            </div>

            {/* LEFT SIDE FACE */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 flex h-full flex-col justify-between p-4 lg:p-6"
              style={{
                width: "var(--tv-depth)",
                transformOrigin: "left center",
                transform: "translateZ(var(--tv-half-depth)) rotateY(90deg)",
                background:
                  "linear-gradient(90deg, #10121a 0%, #1e212e 48%, #2e3242 100%)",
                boxShadow: "inset -1px 0 0 rgba(255,255,255,0.15)",
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              <div
                className="mx-auto mt-5 h-[46%] w-[72%] opacity-60 lg:mt-8"
                style={{
                  backgroundImage:
                    "repeating-linear-gradient(180deg, rgba(0,0,0,0.92) 0px, rgba(0,0,0,0.92) 3px, transparent 3px, transparent 9px)",
                }}
              />
              <div
                className="mx-auto mb-3 h-6 w-[44%] rounded-md border border-white/10 lg:mb-6 lg:h-8"
                style={{
                  background: "linear-gradient(180deg, #0b0c12 0%, #181a24 100%)",
                  boxShadow: "inset 0 3px 8px rgba(0,0,0,0.9)",
                }}
              />
            </div>

            {/* BOTTOM FACE */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 w-full"
              style={{
                height: "var(--tv-depth)",
                transformOrigin: "bottom center",
                transform: "translateZ(var(--tv-half-depth)) rotateX(90deg)",
                background: "#090a0e",
              }}
            />

            {/* BACK FACE */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[12px]"
              style={{
                transform: "translateZ(calc(var(--tv-half-depth) * -1)) rotateY(180deg)",
                background: "linear-gradient(180deg, #121319 0%, #090a0e 100%)",
              }}
            />
          </div>

          {/* ARCHITECTURAL MUSEUM PLINTH */}
          <div
            aria-hidden="true"
            className="pointer-events-none relative -mt-[1px] h-[38px] w-[91%] sm:h-[48px] md:h-[62px] lg:h-[84px] xl:h-[94px]"
            style={{ transformStyle: "preserve-3d" }}
          >
            <div
              className="absolute inset-0"
              style={{
                transform: "translateZ(calc(var(--tv-half-depth) - 10px))",
                background:
                  "linear-gradient(180deg, #222430 0%, #151720 42%, #0b0c12 100%)",
                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.14)",
                borderLeft: "1px solid rgba(255,255,255,0.06)",
                borderRight: "1px solid rgba(255,255,255,0.05)",
              }}
            >
              <div
                className="h-3.5 w-full md:h-5 lg:h-6"
                style={{
                  background: "linear-gradient(180deg, rgba(0,0,0,0.75) 0%, transparent 100%)",
                }}
              />
            </div>

            <div
              className="absolute top-0 left-0 w-full"
              style={{
                height: "calc(var(--tv-depth) - 20px)",
                transformOrigin: "top center",
                transform: "translateZ(calc(var(--tv-half-depth) - 10px)) rotateX(-90deg)",
                background:
                  "radial-gradient(ellipse 75% 75% at 50% 45%, #2a2d3a 0%, #181a24 65%, #11131b 100%)",
                boxShadow: "inset 0 0 28px rgba(0,0,0,0.82)",
              }}
            />

            <div
              className="absolute top-0 right-0 h-full"
              style={{
                width: "calc(var(--tv-depth) - 20px)",
                transformOrigin: "right center",
                transform: "translateZ(calc(var(--tv-half-depth) - 10px)) rotateY(-90deg)",
                background: "linear-gradient(180deg, #1b1d28 0%, #0b0c12 100%)",
                borderTop: "1px solid rgba(255,255,255,0.07)",
              }}
            />

            <div
              className="absolute top-0 left-0 h-full"
              style={{
                width: "calc(var(--tv-depth) - 20px)",
                transformOrigin: "left center",
                transform: "translateZ(calc(var(--tv-half-depth) - 10px)) rotateY(90deg)",
                background: "linear-gradient(180deg, #232635 0%, #0f1118 100%)",
                borderTop: "1px solid rgba(255,255,255,0.09)",
              }}
            />
          </div>
        </div>
      )}
    />
  );
}
