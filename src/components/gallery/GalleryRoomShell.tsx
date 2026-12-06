"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Artwork } from "@/lib/gallery";
import { trackEvent } from "@/lib/analytics";
import { ArtworkInspectModal } from "./ArtworkInspectModal";
import { CuratorNote } from "./CuratorNote";

export type DiffusionSignal = {
  step: number;
  totalSteps: number;
  locked: boolean;
};

export type RoomTheme = "museum" | "frame" | "booth" | "monolith";

type GalleryRoomShellProps = {
  artwork: Artwork;
  mountKey: string;
  mountLabel: string;
  orbitCue?: string;
  roomTheme?: RoomTheme;
  defaultYaw?: number;
  defaultPitch?: number;
  showScrollCue?: boolean;
  headingLevel?: "h1" | "h2";
  showFloorShadow?: boolean;
  renderRig: (ctx: {
    signal: DiffusionSignal;
    tuneNonce: number;
    onTune: () => void;
    onStatusChange: (next: DiffusionSignal) => void;
  }) => React.ReactNode;
};

export const ROOM_PALETTES: Record<
  RoomTheme,
  {
    wall: string;
    seams: string;
    baseboard: string;
    floor: string;
  }
> = {
  museum: {
    wall: [
      "radial-gradient(ellipse 46% 88% at 48% 0%, rgba(226, 189, 108, 0.16) 0%, rgba(212, 168, 42, 0.06) 36%, transparent 72%)",
      "radial-gradient(ellipse 75% 70% at 48% 58%, rgba(56, 62, 88, 0.14) 0%, transparent 74%)",
      "linear-gradient(180deg, #0b0b11 0%, #09090f 70%, #07070c 100%)",
    ].join(", "),
    seams:
      "linear-gradient(90deg, transparent 0%, transparent calc(25% - 1px), rgba(255,255,255,0.03) 25%, transparent calc(25% + 1px), transparent calc(50% - 1px), rgba(255,255,255,0.025) 50%, transparent calc(50% + 1px), transparent calc(75% - 1px), rgba(255,255,255,0.03) 75%, transparent calc(75% + 1px))",
    baseboard:
      "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.03) 18%, rgba(212,168,42,0.08) 46%, rgba(255,255,255,0.03) 82%, transparent 100%)",
    floor: [
      "radial-gradient(ellipse 52% 44% at 48% 12%, rgba(212, 168, 42, 0.09) 0%, rgba(72, 82, 112, 0.07) 44%, transparent 76%)",
      "linear-gradient(180deg, #101017 0%, #0c0c12 45%, #0a0a0f 100%)",
    ].join(", "),
  },
  frame: {
    wall: [
      "radial-gradient(ellipse 42% 82% at 44% 0%, rgba(235, 200, 126, 0.2) 0%, rgba(212, 168, 42, 0.07) 38%, transparent 74%)",
      "radial-gradient(ellipse 68% 68% at 46% 52%, rgba(72, 60, 48, 0.14) 0%, transparent 72%)",
      "linear-gradient(180deg, #0d0c11 0%, #0a090e 72%, #08070b 100%)",
    ].join(", "),
    seams:
      "linear-gradient(90deg, transparent 0%, transparent calc(33% - 1px), rgba(255,244,218,0.028) 33%, transparent calc(33% + 1px), transparent calc(66% - 1px), rgba(255,244,218,0.028) 66%, transparent calc(66% + 1px))",
    baseboard:
      "linear-gradient(90deg, transparent 0%, rgba(255,244,218,0.04) 20%, rgba(212,168,42,0.1) 46%, rgba(255,244,218,0.04) 80%, transparent 100%)",
    floor: [
      "radial-gradient(ellipse 48% 42% at 44% 12%, rgba(212, 168, 42, 0.08) 0%, rgba(62, 54, 48, 0.07) 48%, transparent 78%)",
      "linear-gradient(180deg, #110f14 0%, #0c0b10 46%, #0a0a0f 100%)",
    ].join(", "),
  },
  booth: {
    wall: [
      "radial-gradient(ellipse 46% 84% at 44% 0%, rgba(224, 96, 84, 0.14) 0%, rgba(196, 134, 66, 0.06) 38%, transparent 74%)",
      "radial-gradient(ellipse 68% 64% at 44% 56%, rgba(86, 48, 66, 0.16) 0%, transparent 72%)",
      "linear-gradient(180deg, #0e0a0e 0%, #0a080c 70%, #07060a 100%)",
    ].join(", "),
    seams:
      "linear-gradient(90deg, transparent 0%, transparent calc(28% - 1px), rgba(255,225,215,0.025) 28%, transparent calc(28% + 1px), transparent calc(72% - 1px), rgba(255,225,215,0.025) 72%, transparent calc(72% + 1px))",
    baseboard:
      "linear-gradient(90deg, transparent 0%, rgba(255,220,210,0.04) 18%, rgba(214,72,76,0.12) 45%, rgba(255,220,210,0.04) 82%, transparent 100%)",
    floor: [
      "radial-gradient(ellipse 52% 46% at 44% 14%, rgba(212, 146, 78, 0.1) 0%, rgba(92, 46, 64, 0.09) 46%, transparent 78%)",
      "linear-gradient(180deg, #110c11 0%, #0c090e 48%, #0a0a0f 100%)",
    ].join(", "),
  },
  monolith: {
    wall: [
      "radial-gradient(ellipse 50% 84% at 44% 0%, rgba(178, 198, 236, 0.14) 0%, rgba(122, 160, 210, 0.05) 40%, transparent 74%)",
      "radial-gradient(ellipse 64% 64% at 44% 54%, rgba(212, 168, 42, 0.08) 0%, rgba(82, 152, 164, 0.09) 46%, transparent 76%)",
      "linear-gradient(180deg, #0b0c12 0%, #090a10 70%, #07080d 100%)",
    ].join(", "),
    seams:
      "linear-gradient(90deg, transparent 0%, transparent calc(20% - 1px), rgba(255,255,255,0.026) 20%, transparent calc(20% + 1px), transparent calc(50% - 1px), rgba(255,255,255,0.028) 50%, transparent calc(50% + 1px), transparent calc(80% - 1px), rgba(255,255,255,0.026) 80%, transparent calc(80% + 1px))",
    baseboard:
      "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.04) 16%, rgba(160,196,220,0.12) 44%, rgba(255,255,255,0.04) 84%, transparent 100%)",
    floor: [
      "radial-gradient(ellipse 56% 52% at 44% 14%, rgba(132, 186, 196, 0.11) 0%, rgba(212, 168, 42, 0.06) 44%, transparent 78%)",
      "linear-gradient(180deg, #11131b 0%, #0c0d14 46%, #0a0a0f 100%)",
    ].join(", "),
  },
};

export function GalleryRoomShell({
  artwork,
  mountKey,
  mountLabel,
  orbitCue = "Drag frame to orbit",
  roomTheme = "museum",
  defaultYaw = 21,
  defaultPitch = -5,
  showScrollCue = false,
  headingLevel = "h2",
  showFloorShadow = true,
  renderRig,
}: GalleryRoomShellProps) {
  const rigRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);

  const [dragging, setDragging] = useState(false);
  const [hasOrbited, setHasOrbited] = useState(false);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [tuneNonce, setTuneNonce] = useState(0);
  const [signal, setSignal] = useState<DiffusionSignal>({
    step: 0,
    totalSteps: 24,
    locked: false,
  });

  const targetRef = useRef({ yaw: defaultYaw, pitch: defaultPitch });
  const currentRef = useRef({ yaw: defaultYaw, pitch: defaultPitch });
  const dragRef = useRef({
    pending: false,
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    baseYaw: defaultYaw,
    basePitch: defaultPitch,
  });

  const handleStatusChange = useCallback((next: DiffusionSignal) => {
    setSignal(next);
  }, []);

  const handleTune = useCallback(() => {
    setTuneNonce((n) => n + 1);
    trackEvent("replay_tune", { artwork: artwork.slug, mount: mountKey });
  }, [artwork.slug, mountKey]);

  // Continuous spring loop for 3D rig transform + grounded shadow shift
  useEffect(() => {
    let rafId = 0;
    let lastKey = "";

    const step = () => {
      const cur = currentRef.current;
      const tgt = targetRef.current;
      const ease = dragRef.current.active ? 0.28 : 0.09;

      cur.yaw += (tgt.yaw - cur.yaw) * ease;
      cur.pitch += (tgt.pitch - cur.pitch) * ease;

      const key = `${cur.pitch.toFixed(2)},${cur.yaw.toFixed(2)}`;
      if (key !== lastKey) {
        lastKey = key;
        if (rigRef.current) {
          rigRef.current.style.transform = `rotateX(${cur.pitch.toFixed(2)}deg) rotateY(${cur.yaw.toFixed(2)}deg)`;
        }
        if (shadowRef.current) {
          const shiftX = -cur.yaw * 1.25;
          shadowRef.current.style.transform = `translateX(${shiftX.toFixed(1)}px)`;
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button, a, [data-crt-screen]")) return;
    dragRef.current = {
      pending: true,
      active: false,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseYaw: targetRef.current.yaw,
      basePitch: targetRef.current.pitch,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.pending && !dragRef.current.active) return;
    const dx = event.clientX - dragRef.current.startX;
    const dy = event.clientY - dragRef.current.startY;
    if (!dragRef.current.active) {
      if (Math.hypot(dx, dy) < 7) return;
      dragRef.current.active = true;
      try {
        event.currentTarget.setPointerCapture(dragRef.current.pointerId);
      } catch {
        // ignore if pointer already released
      }
      setDragging(true);
      setHasOrbited(true);
    }
    targetRef.current.yaw = Math.max(-34, Math.min(36, dragRef.current.baseYaw + dx * 0.16));
    targetRef.current.pitch = Math.max(-14, Math.min(12, dragRef.current.basePitch - dy * 0.1));
  };

  const handlePointerUp = () => {
    dragRef.current.pending = false;
    dragRef.current.active = false;
    setDragging(false);
  };

  const palette = ROOM_PALETTES[roomTheme];

  return (
    <section
      aria-label={`${artwork.title} by ${artwork.artist} exhibited on a ${mountLabel}`}
      className="relative z-10 mt-[3.75rem] flex min-h-[calc(100svh-3.75rem)] w-full flex-col overflow-hidden bg-[#07070b] select-none lg:h-[calc(100svh-3.75rem)] lg:min-h-[38rem]"
    >
      {/* Back architectural gallery wall */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[40%] sm:h-[42%] md:h-[46%] lg:h-[66%]"
        style={{ background: palette.wall }}
      />

      {/* Subtle architectural wall seams / formwork */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[40%] opacity-45 sm:h-[42%] md:h-[46%] lg:h-[66%]"
        style={{ backgroundImage: palette.seams }}
      />

      {/* Recessed baseboard shadow crease between wall and floor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[40%] h-[2px] sm:top-[42%] md:top-[46%] lg:top-[66%]"
        style={{
          background: palette.baseboard,
          boxShadow: "0 -10px 26px rgba(0, 0, 0, 0.85)",
        }}
      />

      {/* Dark gallery floor / street asphalt with bounce glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[40%] bottom-0 sm:top-[42%] md:top-[46%] lg:top-[66%]"
        style={{ background: palette.floor }}
      />

      {/* Subtle architectural plaster / concrete grain */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.038]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />

      {/* Responsive gallery layout: balanced vertical stack on phone & iPad; side-by-side on tablet landscape & desktop */}
      <div className="relative z-10 mx-auto flex w-full max-w-[78rem] flex-1 flex-col items-center justify-between gap-5 px-5 pt-5 pb-6 sm:px-6 sm:pt-6 md:px-8 lg:h-full lg:flex-row lg:items-center lg:justify-center lg:gap-10 lg:px-8 lg:pt-14 lg:pb-12 xl:gap-14 xl:px-12">
        <div className="my-auto flex w-full flex-col items-center gap-7 md:gap-9 lg:my-0 lg:flex-row lg:items-center lg:justify-center lg:gap-10 xl:gap-14">
          {/* Orbitable 3D Exhibition Mount */}
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={[
              "relative flex w-full flex-col items-center justify-center lg:flex-1",
              dragging ? "cursor-grabbing" : "cursor-grab",
            ].join(" ")}
            style={{ perspective: "1850px", perspectiveOrigin: "48% 44%", touchAction: "pan-y" }}
          >
            {!hasOrbited ? (
              <p className="pointer-events-none mb-4 hidden font-display text-[0.5625rem] tracking-[0.18em] uppercase text-app-subtle/75 lg:block">
                {orbitCue}
              </p>
            ) : (
              <div className="mb-4 hidden h-[14px] lg:block" aria-hidden="true" />
            )}

            {showFloorShadow ? (
              <div
                ref={shadowRef}
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-2.5 h-10 w-[min(80vw,360px)] rounded-full md:-bottom-4 md:h-16 md:w-[490px] lg:-bottom-5 lg:h-20 lg:w-[min(86vw,540px)]"
                style={{
                  background:
                    "radial-gradient(ellipse at center, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.6) 45%, transparent 74%)",
                  filter: "blur(12px)",
                }}
              />
            ) : null}

            {/* Rotating 3D Sculpture Rig */}
            <div
              ref={rigRef}
              className="relative flex flex-col items-center will-change-transform"
              style={{
                transformStyle: "preserve-3d",
                transform: `rotateX(${defaultPitch}deg) rotateY(${defaultYaw}deg)`,
              }}
            >
              {renderRig({
                signal,
                tuneNonce,
                onTune: handleTune,
                onStatusChange: handleStatusChange,
              })}
            </div>

            {artwork.embed ? (
              <div className="mt-4 flex items-center justify-center lg:hidden">
                <button
                  type="button"
                  onClick={() => setInspectOpen(true)}
                  className="cursor-pointer rounded-full border border-app-border/80 bg-app-bg/80 px-3 py-1 font-display text-[0.5625rem] tracking-[0.15em] uppercase text-app-muted backdrop-blur-sm transition-colors hover:border-app-accent-dim hover:text-app-ink"
                >
                  Open interactive view
                </button>
              </div>
            ) : null}
          </div>

          {/* Curator's Note: below mount on mobile & portrait iPad, beside mount on landscape tablet & desktop */}
          <aside className="relative z-20 w-full max-w-[24rem] shrink-0 sm:max-w-[27rem] md:max-w-[32rem] lg:w-[22.5rem] lg:max-w-none xl:w-[25rem]">
            <CuratorNote
              artwork={artwork}
              headingLevel={headingLevel}
              placement="side"
            />
          </aside>
        </div>

        {/* Scroll cue: in-flow bottom on phone & iPad; pinned bottom-center on desktop */}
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

      <ArtworkInspectModal
        artwork={artwork}
        open={inspectOpen}
        initialMode="live"
        onClose={() => setInspectOpen(false)}
      />
    </section>
  );
}
