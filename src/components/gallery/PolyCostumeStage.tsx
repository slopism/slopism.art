"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BASE_TILE,
  createPolyPerspectiveCamera,
  createPolyScene,
  worldDirectionalLightToPolyCss,
  type PolyMeshHandle,
  type PolySceneHandle,
  type Vec3,
} from "@layoutit/polycss";
import type { Artwork } from "@/lib/gallery";
import { trackEvent } from "@/lib/analytics";
import { withReferal } from "@/lib/links";
import { getPolyCostume } from "@/lib/polycss/costumes";
import { ArtworkInspectModal } from "./ArtworkInspectModal";
import { CuratorNote } from "./CuratorNote";
import { DiffusionScreen } from "./DiffusionScreen";
import type { DiffusionSignal } from "./GalleryRoomShell";

type PolyCostumeStageProps = {
  artwork: Artwork;
  costumeId: string;
  showScrollCue?: boolean;
  headingLevel?: "h1" | "h2";
};

function faceTransform(
  cx: number,
  cy: number,
  cz: number,
  width: number,
  height: number,
  offset: Vec3 = [0, 0, 0]
): string {
  const wpx = width * BASE_TILE;
  const hpx = height * BASE_TILE;
  const x = (cx + offset[0]) * BASE_TILE;
  const y = (cy + offset[1]) * BASE_TILE;
  const z = (cz + offset[2]) * BASE_TILE;
  return `translate3d(${y}px, ${x}px, ${z}px) rotateX(-90deg) translate(${-wpx / 2}px, ${-hpx / 2}px)`;
}

export function PolyCostumeStage({
  artwork,
  costumeId,
  showScrollCue = false,
  headingLevel = "h2",
}: PolyCostumeStageProps) {
  const spec = useMemo(() => getPolyCostume(costumeId), [costumeId]);
  const interactiveParts = useMemo(() => spec.interactiveParts ?? [], [spec]);
  const plates = useMemo(() => artwork.plates ?? [], [artwork.plates]);
  const hasInteractivePlates = interactiveParts.length > 0 && plates.length > 0;

  const stageHostRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PolySceneHandle | null>(null);
  const partMeshesRef = useRef<PolyMeshHandle[]>([]);
  const partButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const partBadgeRefs = useRef<(HTMLDivElement | null)[]>([]);
  const partCurrentOffsetsRef = useRef<Vec3[]>([]);
  const [sceneElement, setSceneElement] = useState<HTMLElement | null>(null);

  const [dragging, setDragging] = useState(false);
  const [hasOrbited, setHasOrbited] = useState(false);
  const [tuneNonce, setTuneNonce] = useState(0);
  const [activePlateIndex, setActivePlateIndex] = useState(0);
  const [hoveredPartIndex, setHoveredPartIndex] = useState<number | null>(null);
  const [hasSwitchedPlate, setHasSwitchedPlate] = useState(false);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [inspectMode, setInspectMode] = useState<"plates" | "live">("plates");
  const [signal, setSignal] = useState<DiffusionSignal>({
    step: 0,
    totalSteps: 24,
    locked: false,
  });

  const activePlateRef = useRef(0);
  const hoveredPartRef = useRef<number | null>(null);
  activePlateRef.current = activePlateIndex;
  hoveredPartRef.current = hoveredPartIndex;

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
    pending: false,
    active: false,
    moved: false,
    pointerId: -1,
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

  const handleSelectPlate = useCallback(
    (index: number) => {
      if (!plates.length) return;
      const clamped = Math.max(0, Math.min(plates.length - 1, index));
      setHasSwitchedPlate(true);
      setActivePlateIndex(clamped);
      setHasOrbited(true);
      trackEvent("select_plate", {
        artwork: artwork.slug,
        mount: costumeId,
        plate: clamped + 1,
      });
    },
    [artwork.slug, costumeId, plates.length]
  );

  // Mount real @layoutit/polycss perspective scene + static + interactive 3D sub-meshes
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
      return Math.max(spec.camera.minZoom ?? 24, Math.min(62, z));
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
    mesh.element.style.pointerEvents = "none";

    // Add interactive sub-meshes (such as pull-out flat-file drawers) with initial active pose
    const mountedParts: PolyMeshHandle[] = [];
    const initialOffsets: Vec3[] = [];
    for (let i = 0; i < interactiveParts.length; i += 1) {
      const part = interactiveParts[i];
      const isActive = part.plateIndex === activePlateRef.current;
      const startOffset: Vec3 = isActive ? [...part.activeOffset] : [0, 0, 0];
      const partMesh = scene.add(
        {
          polygons: part.polygons,
          objectUrls: [],
          warnings: [],
          dispose: () => {},
        },
        {
          id: part.id,
          position: startOffset,
          merge: false,
          meshResolution: "lossless",
        }
      );
      partMesh.element.style.pointerEvents = "none";
      mountedParts.push(partMesh);
      initialOffsets.push(startOffset);
    }
    partMeshesRef.current = mountedParts;
    partCurrentOffsetsRef.current = initialOffsets;

    scene.cameraEl.style.overflow = "visible";
    const details = spec.mountDetails?.(host, scene, artwork);
    details?.resize(host.clientWidth, host.clientHeight);
    details?.paint(scene);

    sceneRef.current = scene;
    setSceneElement(scene.sceneElement);

    const resizeObserver = new ResizeObserver(() => {
      const nextZoom = computeZoom();
      targetRef.current.zoom = nextZoom;
      currentRef.current.zoom = nextZoom;
      scene.camera.update({ zoom: nextZoom });
      scene.applyCamera();
      details?.resize(host.clientWidth, host.clientHeight);
      details?.paint(scene);
    });
    resizeObserver.observe(host);

    // Smooth 60fps damped spring loop for camera orbit + animated 3D drawers
    let rafId = 0;
    let lastCamKey = "";

    const step = () => {
      const cur = currentRef.current;
      const tgt = targetRef.current;
      const ease = dragRef.current.active ? 0.28 : 0.1;

      cur.rotX += (tgt.rotX - cur.rotX) * ease;
      cur.rotY += (tgt.rotY - cur.rotY) * ease;

      const camKey = `${cur.rotX.toFixed(2)},${cur.rotY.toFixed(2)},${cur.zoom.toFixed(2)}`;
      if (camKey !== lastCamKey) {
        lastCamKey = camKey;
        scene.camera.update({
          rotX: cur.rotX,
          rotY: cur.rotY,
          zoom: cur.zoom,
        });
        scene.applyCamera();
        details?.paint(scene);

        if (shadowRef.current) {
          const shiftX = (cur.rotY - spec.camera.rotY) * 1.15;
          shadowRef.current.style.transform = `translateX(${shiftX.toFixed(1)}px)`;
        }
      }

      // Animate interactive 3D parts (drawers) + move their portaled hit targets & badges in lockstep
      const activeIdx = activePlateRef.current;
      const hoveredIdx = hoveredPartRef.current;
      for (let i = 0; i < interactiveParts.length; i += 1) {
        const part = interactiveParts[i];
        const partMesh = partMeshesRef.current[i];
        const curOff = partCurrentOffsetsRef.current[i];
        if (!partMesh || !curOff) continue;

        const targetOff: Vec3 =
          part.plateIndex === activeIdx
            ? part.activeOffset
            : hoveredIdx === i && part.hoverOffset
              ? part.hoverOffset
              : [0, 0, 0];

        const dx = targetOff[0] - curOff[0];
        const dy = targetOff[1] - curOff[1];
        const dz = targetOff[2] - curOff[2];

        if (Math.abs(dx) > 0.0015 || Math.abs(dy) > 0.0015 || Math.abs(dz) > 0.0015) {
          curOff[0] += dx * 0.17;
          curOff[1] += dy * 0.17;
          curOff[2] += dz * 0.17;
          partMesh.setTransform({ position: [curOff[0], curOff[1], curOff[2]] });

          const btn = partButtonRefs.current[i];
          if (btn) {
            btn.style.transform = faceTransform(
              part.hitFace.cx,
              part.hitFace.cy,
              part.hitFace.cz,
              part.hitFace.width,
              part.hitFace.height,
              curOff
            );
          }
          const badgeEl = partBadgeRefs.current[i];
          if (badgeEl && part.badge) {
            badgeEl.style.transform = faceTransform(
              part.badge.cx,
              part.badge.cy,
              part.badge.cz,
              part.badge.width,
              part.badge.height,
              curOff
            );
          }
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      partMeshesRef.current = [];
      partCurrentOffsetsRef.current = [];
      setSceneElement(null);
      sceneRef.current = null;
      details?.destroy();
      scene.destroy();
    };
  }, [spec, interactiveParts, artwork]);

  // Drag-threshold pointer handler so quick taps on drawers/buttons always fire cleanly on mobile and desktop
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const targetEl = event.target as HTMLElement;
    if (targetEl.closest("[data-poly-opening], a")) return;
    dragRef.current = {
      pending: true,
      active: false,
      moved: false,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseRotX: targetRef.current.rotX,
      baseRotY: targetRef.current.rotY,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.pending && !dragRef.current.active) return;
    const dx = event.clientX - dragRef.current.startX;
    const dy = event.clientY - dragRef.current.startY;

    if (!dragRef.current.active) {
      if (Math.hypot(dx, dy) < 7) return;
      dragRef.current.active = true;
      dragRef.current.moved = true;
      try {
        event.currentTarget.setPointerCapture(dragRef.current.pointerId);
      } catch {
        // ignore if pointer already released
      }
      setDragging(true);
      setHasOrbited(true);
    }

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
    dragRef.current.pending = false;
    dragRef.current.active = false;
    setDragging(false);
    // Reset moved flag after the current click tick so a real drag never triggers a drawer click
    if (dragRef.current.moved) {
      window.setTimeout(() => {
        dragRef.current.moved = false;
      }, 0);
    }
  };

  const palette = spec.roomPalette;
  const openWpx = spec.opening.width * BASE_TILE;
  const openHpx = spec.opening.height * BASE_TILE;
  const openTransform = faceTransform(
    spec.opening.cx,
    spec.opening.cy,
    spec.opening.cz,
    spec.opening.width,
    spec.opening.height
  );

  const markWpx = spec.makerMark.width * BASE_TILE;
  const markHpx = spec.makerMark.height * BASE_TILE;
  const markTransform = faceTransform(
    spec.makerMark.cx,
    spec.makerMark.cy,
    spec.makerMark.cz,
    spec.makerMark.width,
    spec.makerMark.height
  );

  const markVisual = {
    color: spec.makerMark.color,
    textShadow: spec.makerMark.textShadow ?? "none",
  };

  const replayWpx = spec.replayHotspot.width * BASE_TILE;
  const replayHpx = spec.replayHotspot.height * BASE_TILE;
  const replayTransform = faceTransform(
    spec.replayHotspot.cx,
    spec.replayHotspot.cy,
    spec.replayHotspot.cz,
    spec.replayHotspot.width,
    spec.replayHotspot.height
  );

  const activePlate = hasInteractivePlates ? plates[activePlateIndex] ?? plates[0] : null;
  const displayTargetSrc = activePlate ? activePlate.image : artwork.visual.image;
  const showInlineEmbed = artwork.embed && !hasInteractivePlates;

  return (
    <section
      aria-label={`${artwork.title} by ${artwork.artist} exhibited in a ${spec.mountLabel}`}
      className="relative z-10 mt-[3.75rem] flex min-h-[calc(100svh-3.75rem)] w-full flex-col overflow-hidden bg-[#07070b] select-none lg:h-[calc(100svh-3.75rem)] lg:min-h-[38rem]"
    >
      {/* Screen-reader-only status */}
      <span className="sr-only" aria-live="polite">
        {activePlate
          ? `Drawer ${activePlate.label} open: ${activePlate.caption}`
          : signal.locked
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
              <p className="pointer-events-none mb-2 font-display text-[0.5625rem] tracking-[0.18em] uppercase text-app-subtle/80">
                {spec.orbitCue}
              </p>
            ) : (
              <div className="mb-2 h-[14px]" aria-hidden="true" />
            )}

            {/* PolyCSS 3D Perspective Stage Host */}
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ touchAction: "pan-y" }}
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
                data-costume={costumeId}
                className="relative h-full w-full"
                style={{ overflow: "visible" }}
              />

              {/* Portal live interactive surface + 3D interactive drawers + maker mark directly inside .polycss-scene */}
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
                          targetSrc={displayTargetSrc}
                          embedUrl={artwork.embedUrl ?? artwork.externalUrl}
                          embed={showInlineEmbed}
                          embedFit={artwork.embedFit}
                          pageOffsetY={spec.opening.pageOffsetY}
                          title={
                            activePlate
                              ? `${artwork.title} (${activePlate.label}): ${activePlate.caption}`
                              : `${artwork.title} by ${artwork.artist}`
                          }
                          interactive={showInlineEmbed}
                          tuneNonce={tuneNonce}
                          surface={spec.opening.surface}
                          noiseFloorRgb={spec.opening.noiseFloorRgb}
                          hideOverlayWhenLive={spec.opening.hideOverlayWhenLive}
                          convergeDurationMs={hasSwitchedPlate ? 680 : 1850}
                          imageAlign={hasInteractivePlates ? "center" : "top"}
                          onStatusChange={handleStatusChange}
                        />

                        {/* Tapping the matted archival print itself opens full-screen inspection + flat live archive */}
                        {hasInteractivePlates ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (dragRef.current.moved) return;
                              setInspectMode("plates");
                              setInspectOpen(true);
                            }}
                            aria-label={`Inspect ${artwork.title} plate ${activePlate?.label ?? "01"} full size`}
                            title="Inspect print or open live archive"
                            className="absolute inset-0 z-[6] cursor-zoom-in border-0 bg-transparent focus:outline-none"
                          />
                        ) : null}
                      </div>

                      {/* 3D Interactive Sub-Part Badges & Click/Tap Faces (must be direct children of .polycss-scene to preserve 3D space) */}
                      {interactiveParts.map((part, idx) => {
                        const isActive = part.plateIndex === activePlateIndex;
                        const initOff: Vec3 = isActive ? part.activeOffset : [0, 0, 0];
                        return (
                          <Fragment key={part.id}>
                            {part.badge ? (
                              <div
                                ref={(el) => {
                                  partBadgeRefs.current[idx] = el;
                                }}
                                aria-hidden="true"
                                className="pointer-events-none absolute top-0 left-0 flex items-center justify-center font-display text-[8px] font-bold tracking-[0.18em] transition-colors duration-200"
                                style={{
                                  width: `${part.badge.width * BASE_TILE}px`,
                                  height: `${part.badge.height * BASE_TILE}px`,
                                  transformOrigin: "0 0",
                                  transform: faceTransform(
                                    part.badge.cx,
                                    part.badge.cy,
                                    part.badge.cz,
                                    part.badge.width,
                                    part.badge.height,
                                    initOff
                                  ),
                                  backfaceVisibility: "hidden",
                                  backgroundColor: isActive ? "#f0c824" : "#ece8dd",
                                  color: "#15181e",
                                }}
                              >
                                {part.badge.text}
                              </div>
                            ) : null}

                            <button
                              ref={(el) => {
                                partButtonRefs.current[idx] = el;
                              }}
                              type="button"
                              data-poly-drawer={part.id}
                              aria-label={
                                plates[part.plateIndex]
                                  ? `${part.ariaLabel}: ${plates[part.plateIndex].caption}`
                                  : part.ariaLabel
                              }
                              aria-pressed={isActive}
                              title={
                                plates[part.plateIndex]
                                  ? `Drawer ${part.label}: ${plates[part.plateIndex].caption}`
                                  : part.ariaLabel
                              }
                              onMouseEnter={() => setHoveredPartIndex(idx)}
                              onMouseLeave={() =>
                                setHoveredPartIndex((cur) => (cur === idx ? null : cur))
                              }
                              onClick={() => {
                                if (dragRef.current.moved) return;
                                handleSelectPlate(part.plateIndex);
                              }}
                              className="absolute top-0 left-0 cursor-pointer border-0 bg-transparent focus:outline-none"
                              style={{
                                width: `${part.hitFace.width * BASE_TILE}px`,
                                height: `${part.hitFace.height * BASE_TILE}px`,
                                transformOrigin: "0 0",
                                transform: faceTransform(
                                  part.hitFace.cx,
                                  part.hitFace.cy,
                                  part.hitFace.cz,
                                  part.hitFace.width,
                                  part.hitFace.height,
                                  initOff
                                ),
                                backfaceVisibility: "hidden",
                                pointerEvents: "auto",
                              }}
                            />
                          </Fragment>
                        );
                      })}

                      {spec.signOverlay ? (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute top-0 left-0 flex items-center justify-center"
                          style={{
                            width: `${spec.signOverlay.width * BASE_TILE}px`,
                            height: `${spec.signOverlay.height * BASE_TILE}px`,
                            transformOrigin: "0 0",
                            transform: faceTransform(
                              spec.signOverlay.cx,
                              spec.signOverlay.cy,
                              spec.signOverlay.cz,
                              spec.signOverlay.width,
                              spec.signOverlay.height
                            ),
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

                      {/* Subtle clickable physical prop hotspot (optical loupe / lamp pull-chain / wall label / talkback switch) */}
                      <button
                        type="button"
                        onClick={() => {
                          if (dragRef.current.moved) return;
                          handleTune();
                        }}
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

            {/* Quiet archival plate caption + flat mobile-safe inspection triggers */}
            {hasInteractivePlates && activePlate ? (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center">
                <span className="font-display text-[0.625rem] tracking-[0.14em] uppercase text-app-muted">
                  <span className="text-app-accent">Drawer {activePlate.label}</span>
                  {" · "}
                  {activePlate.caption}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setInspectMode("plates");
                      setInspectOpen(true);
                    }}
                    className="cursor-pointer rounded-[3px] border border-app-border/80 bg-app-bg/75 px-2.5 py-1 font-display text-[0.5625rem] tracking-[0.14em] uppercase text-app-muted transition-colors hover:border-app-accent-dim hover:text-app-ink"
                  >
                    Inspect print
                  </button>
                  {artwork.embed ? (
                    <button
                      type="button"
                      onClick={() => {
                        setInspectMode("live");
                        setInspectOpen(true);
                      }}
                      className="cursor-pointer rounded-[3px] border border-app-border/80 bg-app-bg/75 px-2.5 py-1 font-display text-[0.5625rem] tracking-[0.14em] uppercase text-app-muted transition-colors hover:border-app-accent-dim hover:text-app-ink"
                    >
                      Live archive
                    </button>
                  ) : null}
                </div>
              </div>
            ) : artwork.embed ? (
              <div className="mt-2 flex items-center justify-center lg:hidden">
                <button
                  type="button"
                  onClick={() => {
                    setInspectMode("live");
                    setInspectOpen(true);
                  }}
                  className="cursor-pointer rounded-full border border-app-border/80 bg-app-bg/80 px-3 py-1 font-display text-[0.5625rem] tracking-[0.15em] uppercase text-app-muted backdrop-blur-sm transition-colors hover:border-app-accent-dim hover:text-app-ink"
                >
                  Open interactive view
                </button>
              </div>
            ) : null}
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

      {/* Flat un-transformed modal for full-screen print viewing and mobile-accessible live iframes */}
      <ArtworkInspectModal
        artwork={artwork}
        open={inspectOpen}
        initialMode={inspectMode}
        activePlateIndex={activePlateIndex}
        onSelectPlate={handleSelectPlate}
        onClose={() => setInspectOpen(false)}
      />
    </section>
  );
}
