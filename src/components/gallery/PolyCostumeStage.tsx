"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BASE_TILE,
  createPolyPerspectiveCamera,
  createPolyScene,
  worldDirectionalLightToPolyCss,
  type PolySceneHandle,
} from "@layoutit/polycss";
import type { Artwork } from "@/lib/gallery";
import { trackEvent } from "@/lib/analytics";
import { withReferal } from "@/lib/links";
import { getPolyCostume, type CostumeId } from "@/lib/polycss/costumes";
import { CuratorNote } from "./CuratorNote";
import { DiffusionScreen } from "./DiffusionScreen";
import { ROOM_PALETTES, type DiffusionSignal } from "./GalleryRoomShell";

type PolyCostumeStageProps = {
  artwork: Artwork;
  costumeId: CostumeId;
  showScrollCue?: boolean;
  headingLevel?: "h1" | "h2";
};

export function PolyCostumeStage({
  artwork,
  costumeId,
  showScrollCue = false,
  headingLevel = "h2",
}: PolyCostumeStageProps) {
  const spec = useMemo(() => getPolyCostume(costumeId), [costumeId]);

  const stageHostRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PolySceneHandle | null>(null);
  const [sceneElement, setSceneElement] = useState<HTMLElement | null>(null);

  const [dragging, setDragging] = useState(false);
  const [hasOrbited, setHasOrbited] = useState(false);
  const [tuneNonce, setTuneNonce] = useState(0);
  const [signal, setSignal] = useState<DiffusionSignal>({
    step: 0,
    totalSteps: 24,
    locked: false,
  });

  const targetRef = useRef({
    rotX: spec.camera.rotX,
    rotY: spec.camera.rotY,
    zoom: 44,
  });
  const currentRef = useRef({
    rotX: spec.camera.rotX,
    rotY: spec.camera.rotY,
    zoom: 44,
  });
  const dragRef = useRef({
    active: false,
    startX: 0,
    startY: 0,
    baseRotX: spec.camera.rotX,
    baseRotY: spec.camera.rotY,
  });

  const handleStatusChange = useCallback((next: DiffusionSignal) => {
    setSignal(next);
  }, []);

  const handleTune = useCallback(() => {
    setTuneNonce((n) => n + 1);
    trackEvent("replay_tune", { artwork: artwork.slug, mount: costumeId });
  }, [artwork.slug, costumeId]);

  // Mount real @layoutit/polycss perspective scene + procedural 3D costume polygons
  useEffect(() => {
    const host = stageHostRef.current;
    if (!host) return;

    const computeZoom = () => {
      const w = host.clientWidth || 560;
      const h = host.clientHeight || 460;
      const z = Math.min(
        (w * 0.94) / spec.camera.fitWidth,
        (h * 0.92) / spec.camera.fitHeight
      );
      return Math.max(24, Math.min(62, z));
    };

    const initialZoom = computeZoom();
    targetRef.current = {
      rotX: spec.camera.rotX,
      rotY: spec.camera.rotY,
      zoom: initialZoom,
    };
    currentRef.current = {
      rotX: spec.camera.rotX,
      rotY: spec.camera.rotY,
      zoom: initialZoom,
    };

    const camera = createPolyPerspectiveCamera({
      rotX: spec.camera.rotX,
      rotY: spec.camera.rotY,
      zoom: initialZoom,
      target: spec.camera.target,
      perspective: spec.camera.perspective,
    });

    const scene = createPolyScene(host, {
      camera,
      directionalLight: worldDirectionalLightToPolyCss(spec.directionalLight),
      pointLights: spec.pointLights,
      ambientLight: spec.ambientLight,
      textureLighting: "baked",
      autoCenter: false,
    });

    const mesh = scene.add(
      {
        polygons: spec.polygons,
        objectUrls: [],
        warnings: [],
        dispose: () => {},
      },
      {
        id: spec.id,
        merge: false,
        meshResolution: "lossless",
      }
    );

    // Ensure CSS polygon faces never intercept live clicks meant for the embedded site
    mesh.element.style.pointerEvents = "none";
    scene.cameraEl.style.overflow = "visible";

    sceneRef.current = scene;
    setSceneElement(scene.sceneElement);

    const resizeObserver = new ResizeObserver(() => {
      const nextZoom = computeZoom();
      targetRef.current.zoom = nextZoom;
      currentRef.current.zoom = nextZoom;
      scene.camera.update({ zoom: nextZoom });
      scene.applyCamera();
    });
    resizeObserver.observe(host);

    // Smooth damped spring loop for drag-to-orbit camera updates
    let rafId = 0;
    let lastKey = "";

    const step = () => {
      const cur = currentRef.current;
      const tgt = targetRef.current;
      const ease = dragRef.current.active ? 0.28 : 0.1;

      cur.rotX += (tgt.rotX - cur.rotX) * ease;
      cur.rotY += (tgt.rotY - cur.rotY) * ease;

      const key = `${cur.rotX.toFixed(2)},${cur.rotY.toFixed(2)},${cur.zoom.toFixed(2)}`;
      if (key !== lastKey) {
        lastKey = key;
        scene.camera.update({
          rotX: cur.rotX,
          rotY: cur.rotY,
          zoom: cur.zoom,
        });
        scene.applyCamera();

        if (shadowRef.current) {
          const shiftX = (cur.rotY - spec.camera.rotY) * 1.15;
          shadowRef.current.style.transform = `translateX(${shiftX.toFixed(1)}px)`;
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      setSceneElement(null);
      sceneRef.current = null;
      scene.destroy();
    };
  }, [spec]);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button, a, [data-poly-opening]")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      active: true,
      startX: event.clientX,
      startY: event.clientY,
      baseRotX: targetRef.current.rotX,
      baseRotY: targetRef.current.rotY,
    };
    setDragging(true);
    setHasOrbited(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = event.clientX - dragRef.current.startX;
    const dy = event.clientY - dragRef.current.startY;
    const nextRotY = dragRef.current.baseRotY - dx * 0.16;
    const nextRotX = dragRef.current.baseRotX - dy * 0.11;
    targetRef.current.rotY = Math.max(
      spec.camera.minRotY,
      Math.min(spec.camera.maxRotY, nextRotY)
    );
    targetRef.current.rotX = Math.max(
      spec.camera.minRotX,
      Math.min(spec.camera.maxRotX, nextRotX)
    );
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
    setDragging(false);
  };

  const palette = ROOM_PALETTES[spec.roomTheme];
  const openWpx = spec.opening.width * BASE_TILE;
  const openHpx = spec.opening.height * BASE_TILE;
  const openTransform = `translate3d(${spec.opening.cy * BASE_TILE}px, ${spec.opening.cx * BASE_TILE}px, ${spec.opening.cz * BASE_TILE}px) rotateX(-90deg) translate(${-openWpx / 2}px, ${-openHpx / 2}px)`;

  const markWpx = spec.makerMark.width * BASE_TILE;
  const markHpx = spec.makerMark.height * BASE_TILE;
  const markTransform = `translate3d(${spec.makerMark.cy * BASE_TILE}px, ${spec.makerMark.cx * BASE_TILE}px, ${spec.makerMark.cz * BASE_TILE}px) rotateX(-90deg) translate(${-markWpx / 2}px, ${-markHpx / 2}px)`;

  const markVisual =
    spec.makerMark.style === "embossed-gold"
      ? {
          color: "rgba(44, 28, 6, 0.56)",
          textShadow: "0 0.5px 0 rgba(255, 240, 180, 0.28)",
        }
      : spec.makerMark.style === "etched-slate"
        ? {
            color: "rgba(210, 218, 232, 0.3)",
            textShadow: "none",
          }
        : {
            color: "rgba(235, 200, 160, 0.3)",
            textShadow: "none",
          };

  const replayWpx = spec.replayHotspot.width * BASE_TILE;
  const replayHpx = spec.replayHotspot.height * BASE_TILE;
  const replayTransform = `translate3d(${spec.replayHotspot.cy * BASE_TILE}px, ${spec.replayHotspot.cx * BASE_TILE}px, ${spec.replayHotspot.cz * BASE_TILE}px) rotateX(-90deg) translate(${-replayWpx / 2}px, ${-replayHpx / 2}px)`;

  return (
    <section
      aria-label={`${artwork.title} by ${artwork.artist} exhibited in a ${spec.mountLabel}`}
      className="relative z-10 mt-[3.75rem] flex min-h-[calc(100svh-3.75rem)] w-full flex-col overflow-hidden bg-[#07070b] select-none lg:h-[calc(100svh-3.75rem)] lg:min-h-[38rem]"
    >
      {/* Screen-reader-only convergence status (never shown as a monitor HUD on non-CRT mounts) */}
      <span className="sr-only" aria-live="polite">
        {signal.locked
          ? `${artwork.title} live surface ready`
          : `Resolving ${artwork.title}, step ${signal.step} of ${signal.totalSteps}`}
      </span>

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
          {/* Orbitable 3D PolyCSS Costume Column */}
          <div className="relative flex w-full flex-col items-center justify-center lg:flex-1">
            {!hasOrbited ? (
              <p className="pointer-events-none mb-2 hidden font-display text-[0.5625rem] tracking-[0.18em] uppercase text-app-subtle/75 lg:block">
                {spec.orbitCue}
              </p>
            ) : (
              <div className="mb-2 hidden h-[14px] lg:block" aria-hidden="true" />
            )}

            {/* PolyCSS 3D Perspective Stage Host */}
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={[
                "relative flex h-[min(48svh,22rem)] w-full max-w-[34rem] items-center justify-center sm:h-[25rem] md:h-[29rem] lg:h-[min(66svh,36rem)] lg:max-w-none",
                dragging ? "cursor-grabbing" : "cursor-grab",
              ].join(" ")}
            >
              {spec.showFloorShadow ? (
                <div
                  ref={shadowRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-1 h-10 w-[min(78vw,340px)] rounded-full md:bottom-2 md:h-14 md:w-[460px] lg:bottom-3 lg:h-16 lg:w-[min(80vw,520px)]"
                  style={{
                    background:
                      "radial-gradient(ellipse at center, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.52) 48%, transparent 74%)",
                    filter: "blur(12px)",
                  }}
                />
              ) : null}

              <div
                ref={stageHostRef}
                className="relative h-full w-full"
                style={{ overflow: "visible" }}
              />

              {/* Portal live interactive surface + optional 3D sign directly inside .polycss-scene */}
              {sceneElement
                ? createPortal(
                    <>
                      <div
                        data-poly-opening="true"
                        className="absolute top-0 left-0 cursor-auto overflow-hidden"
                        style={{
                          width: `${openWpx}px`,
                          height: `${openHpx}px`,
                          transformOrigin: "0 0",
                          transform: openTransform,
                          borderRadius: `${spec.opening.borderRadiusPx ?? 0}px`,
                          backfaceVisibility: "hidden",
                          pointerEvents: "auto",
                        }}
                      >
                        <DiffusionScreen
                          targetSrc={artwork.visual.image}
                          embedUrl={artwork.externalUrl}
                          embed={artwork.embed}
                          title={`${artwork.title} by ${artwork.artist}`}
                          interactive={artwork.embed}
                          tuneNonce={tuneNonce}
                          surface={spec.opening.surface}
                          onStatusChange={handleStatusChange}
                        />
                      </div>

                      {spec.signOverlay ? (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute top-0 left-0 flex items-center justify-center"
                          style={{
                            width: `${spec.signOverlay.width * BASE_TILE}px`,
                            height: `${spec.signOverlay.height * BASE_TILE}px`,
                            transformOrigin: "0 0",
                            transform: `translate3d(${spec.signOverlay.cy * BASE_TILE}px, ${spec.signOverlay.cx * BASE_TILE}px, ${spec.signOverlay.cz * BASE_TILE}px) rotateX(-90deg) translate(${(-spec.signOverlay.width * BASE_TILE) / 2}px, ${(-spec.signOverlay.height * BASE_TILE) / 2}px)`,
                            backfaceVisibility: "hidden",
                          }}
                        >
                          <span
                            className="font-display text-[17px] font-bold tracking-[0.26em] uppercase text-[#fff2f2]"
                            style={{
                              textShadow:
                                "0 0 10px rgba(255,95,100,0.95), 0 0 22px rgba(255,40,50,0.75)",
                            }}
                          >
                            {spec.signOverlay.text}
                          </span>
                        </div>
                      ) : null}

                      {/* Discreet maker's mark stamped flush into the 3D physical costume */}
                      <a
                        href={withReferal("https://polycss.com/")}
                        target="_blank"
                        rel="noopener"
                        title="Rendered with PolyCSS"
                        onClick={() =>
                          trackEvent("click_polycss", {
                            artwork: artwork.slug,
                            mount: costumeId,
                          })
                        }
                        className="absolute top-0 left-0 flex cursor-pointer items-center justify-center font-display text-[7.5px] tracking-[0.18em] lowercase transition-opacity hover:opacity-100"
                        style={{
                          width: `${markWpx}px`,
                          height: `${markHpx}px`,
                          transformOrigin: "0 0",
                          transform: markTransform,
                          backfaceVisibility: "hidden",
                          pointerEvents: "auto",
                          color: markVisual.color,
                          textShadow: markVisual.textShadow,
                        }}
                      >
                        polycss.com
                      </a>

                      {/* Subtle clickable physical prop hotspot (lamp pull-chain / wall label / talkback switch) */}
                      <button
                        type="button"
                        onClick={handleTune}
                        aria-label={spec.replayHotspot.ariaLabel}
                        title={spec.replayHotspot.ariaLabel}
                        className="absolute top-0 left-0 cursor-pointer border-0 bg-transparent"
                        style={{
                          width: `${replayWpx}px`,
                          height: `${replayHpx}px`,
                          transformOrigin: "0 0",
                          transform: replayTransform,
                          backfaceVisibility: "hidden",
                          pointerEvents: "auto",
                        }}
                      />
                    </>,
                    sceneElement
                  )
                : null}
            </div>
          </div>

          {/* Curator's Note */}
          <aside className="relative z-20 w-full max-w-[24rem] shrink-0 sm:max-w-[27rem] md:max-w-[32rem] lg:w-[22.5rem] lg:max-w-none xl:w-[25rem]">
            <CuratorNote
              artwork={artwork}
              headingLevel={headingLevel}
              placement="side"
            />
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
