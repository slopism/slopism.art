"use client";

import { useEffect, useRef, useState } from "react";

type DiffusionScreenProps = {
  targetSrc: string;
  embedUrl?: string;
  embed?: boolean;
  embedFit?: "page" | "native" | "loop-video";
  pageOffsetY?: number;
  title: string;
  interactive: boolean;
  tuneNonce: number;
  surface?: "crt" | "canvas" | "vocal" | "led" | "film" | "mirror";
  noiseFloorRgb?: [number, number, number];
  hideOverlayWhenLive?: boolean;
  convergeDurationMs?: number;
  imageAlign?: "top" | "center";
  onStatusChange?: (status: { step: number; totalSteps: number; locked: boolean }) => void;
};

const TOTAL_STEPS = 24;
const CONVERGE_DURATION_MS = 2100;
const CANVAS_W = 480;
const CANVAS_H = 340;

export function DiffusionScreen({
  targetSrc,
  embedUrl,
  embed = false,
  embedFit = "page",
  pageOffsetY = 0,
  title,
  interactive,
  tuneNonce,
  surface = "crt",
  noiseFloorRgb,
  hideOverlayWhenLive = false,
  convergeDurationMs = CONVERGE_DURATION_MS,
  imageAlign = "top",
  onStatusChange,
}: DiffusionScreenProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [iframeReady, setIframeReady] = useState(!embed);
  const [converged, setConverged] = useState(false);
  const [paused, setPaused] = useState(false);
  const [containerSize, setContainerSize] = useState({ width: 460, height: 340 });

  const toggleLoopPlayback = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const nextPaused = !paused;
    win.postMessage(
      JSON.stringify({
        event: "command",
        func: nextPaused ? "pauseVideo" : "playVideo",
        args: [],
      }),
      "*"
    );
    setPaused(nextPaused);
  };

  // Measure the un-rotated local CSS box (offsetWidth/offsetHeight) so 3D
  // rotation on ancestor elements never skews the scaled wrapper math.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w > 10 && h > 10) {
        setContainerSize({ width: w, height: h });
      }
    };
    update();

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Run real progressive diffusion denoising from raw noise -> targetSrc capture
  useEffect(() => {
    let cancelled = false;
    let rafId = 0;

    setConverged(false);
    onStatusChange?.({ step: 0, totalSteps: TOTAL_STEPS, locked: false });

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    // Offscreen low-res staging canvas for blocky latent denoising steps
    const sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = CANVAS_W;
    sampleCanvas.height = CANVAS_H;
    const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
    if (!sampleCtx) return;

    const img = new Image();
    img.crossOrigin = "anonymous";
    let imageLoaded = false;
    let targetPixels: Uint8ClampedArray | null = null;
    let startTime = 0;

    // Fast deterministic-ish PRNG for crisp 60fps noise without slow Math.random overhead
    let seed = (Date.now() ^ (tuneNonce * 2654435761)) >>> 0;
    const nextRand = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const drawNoiseOnly = () => {
      const frame = ctx.createImageData(CANVAS_W, CANVAS_H);
      const data = frame.data;
      const cell = 6;
      for (let y = 0; y < CANVAS_H; y += cell) {
        for (let x = 0; x < CANVAS_W; x += cell) {
          const base = 16 + nextRand() * 115;
          const tint = (nextRand() - 0.5) * 38;
          const r = Math.min(255, Math.max(0, base + tint * 1.1));
          const g = Math.min(255, Math.max(0, base + tint * 0.4));
          const b = Math.min(255, Math.max(0, base - tint * 0.7));
          for (let dy = 0; dy < cell && y + dy < CANVAS_H; dy += 1) {
            for (let dx = 0; dx < cell && x + dx < CANVAS_W; dx += 1) {
              const idx = ((y + dy) * CANVAS_W + (x + dx)) * 4;
              const grain = (nextRand() - 0.5) * 30;
              data[idx] = Math.min(255, Math.max(0, r + grain));
              data[idx + 1] = Math.min(255, Math.max(0, g + grain));
              data[idx + 2] = Math.min(255, Math.max(0, b + grain));
              data[idx + 3] = 255;
            }
          }
        }
      }
      ctx.putImageData(frame, 0, 0);
    };

    img.onload = () => {
      if (cancelled) return;
      // Cover-crop target capture into CANVAS_W x CANVAS_H
      const scale = Math.max(CANVAS_W / img.width, CANVAS_H / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (CANVAS_W - drawW) / 2;
      const dy = imageAlign === "center" ? (CANVAS_H - drawH) * 0.24 : 0;
      sampleCtx.drawImage(img, dx, dy, drawW, drawH);
      targetPixels = sampleCtx.getImageData(0, 0, CANVAS_W, CANVAS_H).data;
      imageLoaded = true;
      startTime = performance.now();
    };
    img.src = targetSrc;

    let lastStepReported = -1;
    let lastDrawTime = 0;

    const tick = (now: number) => {
      if (cancelled) return;

      // Throttle noise canvas updates to ~24fps so diffusion steps look cinematic and crisp
      if (now - lastDrawTime < 42) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      lastDrawTime = now;

      if (!imageLoaded || !targetPixels) {
        drawNoiseOnly();
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const elapsed = now - startTime;
      const linearT = Math.min(1, elapsed / convergeDurationMs);
      // Smooth ease-out curve so early frames linger in noise and final steps snap clean
      const t = 1 - Math.pow(1 - linearT, 1.85);
      const step = Math.min(TOTAL_STEPS, Math.max(1, Math.round(t * TOTAL_STEPS)));

      if (linearT >= 1) {
        ctx.drawImage(sampleCanvas, 0, 0);
        onStatusChange?.({ step: TOTAL_STEPS, totalSteps: TOTAL_STEPS, locked: true });
        setConverged(true);
        return;
      }

      if (step !== lastStepReported) {
        lastStepReported = step;
        onStatusChange?.({ step, totalSteps: TOTAL_STEPS, locked: false });
      }

      // Quantized block size collapses from coarse latent grid -> 1px crisp image
      const blockSize =
        t < 0.22
          ? 24
          : t < 0.42
            ? 14
            : t < 0.62
              ? 8
              : t < 0.78
                ? 4
                : t < 0.9
                  ? 2
                  : 1;

      const noiseAmp = Math.pow(1 - t, 1.95) * 235;
      const signalMix = Math.min(1, Math.pow(t, 0.85));
      const frame = ctx.createImageData(CANVAS_W, CANVAS_H);
      const out = frame.data;

      if (blockSize > 1) {
        for (let by = 0; by < CANVAS_H; by += blockSize) {
          const sy = Math.min(CANVAS_H - 1, by + (blockSize >> 1));
          for (let bx = 0; bx < CANVAS_W; bx += blockSize) {
            const sx = Math.min(CANVAS_W - 1, bx + (blockSize >> 1));
            const sIdx = (sy * CANVAS_W + sx) * 4;
            const tr = targetPixels[sIdx];
            const tg = targetPixels[sIdx + 1];
            const tb = targetPixels[sIdx + 2];

            // Subtle mount-matched diffusion palette (impasto ochre, mineral cyan, studio plum, CRT snow)
            const nr = (nextRand() - 0.5) * noiseAmp * 1.15;
            const ng = (nextRand() - 0.5) * noiseAmp;
            const nb = (nextRand() - 0.5) * noiseAmp * 1.1;

            const floorR = noiseFloorRgb?.[0] ?? (surface === "canvas" ? 64 : surface === "vocal" ? 48 : surface === "led" ? 26 : surface === "mirror" ? 76 : surface === "film" ? 24 : 34);
            const floorG = noiseFloorRgb?.[1] ?? (surface === "canvas" ? 50 : surface === "vocal" ? 28 : surface === "led" ? 44 : surface === "mirror" ? 36 : surface === "film" ? 30 : 30);
            const floorB = noiseFloorRgb?.[2] ?? (surface === "canvas" ? 30 : surface === "vocal" ? 38 : surface === "led" ? 54 : surface === "mirror" ? 68 : surface === "film" ? 46 : 40);

            const baseR = tr * signalMix + (floorR + nr) * (1 - signalMix) + nr * 0.45;
            const baseG = tg * signalMix + (floorG + ng) * (1 - signalMix) + ng * 0.45;
            const baseB = tb * signalMix + (floorB + nb) * (1 - signalMix) + nb * 0.45;

            const endY = Math.min(CANVAS_H, by + blockSize);
            const endX = Math.min(CANVAS_W, bx + blockSize);
            for (let y = by; y < endY; y += 1) {
              let rowOff = (y * CANVAS_W + bx) * 4;
              for (let x = bx; x < endX; x += 1) {
                const fine = (nextRand() - 0.5) * noiseAmp * 0.35;
                out[rowOff] = Math.min(255, Math.max(0, baseR + fine));
                out[rowOff + 1] = Math.min(255, Math.max(0, baseG + fine));
                out[rowOff + 2] = Math.min(255, Math.max(0, baseB + fine));
                out[rowOff + 3] = 255;
                rowOff += 4;
              }
            }
          }
        }
      } else {
        for (let i = 0; i < out.length; i += 4) {
          const n = (nextRand() - 0.5) * noiseAmp;
          out[i] = Math.min(255, Math.max(0, targetPixels[i] + n));
          out[i + 1] = Math.min(255, Math.max(0, targetPixels[i + 1] + n * 0.92));
          out[i + 2] = Math.min(255, Math.max(0, targetPixels[i + 2] + n * 1.05));
          out[i + 3] = 255;
        }
      }

      ctx.putImageData(frame, 0, 0);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [targetSrc, tuneNonce, surface, noiseFloorRgb, convergeDurationMs, imageAlign, onStatusChange]);

  const virtualWidth = 1040;
  const scale = containerSize.width / virtualWidth;
  const virtualHeight = Math.max(pageOffsetY ? 1 : 640, Math.round(containerSize.height / scale));
  const revealLive = converged && iframeReady;

  useEffect(() => {
    const viewport = iframeRef.current?.parentElement;
    if (viewport && pageOffsetY) viewport.scrollTop = pageOffsetY;
  }, [pageOffsetY, embedUrl]);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-[#06060a]"
    >
      {/* Target capture stays underneath as instant poster for non-embed works */}
      <img
        src={targetSrc}
        alt={title}
        className={[
          "pointer-events-none absolute inset-0 z-[1] h-full w-full object-cover",
          imageAlign === "center" ? "object-[50%_24%]" : "object-top",
        ].join(" ")}
      />

      {/* Loop-video mode: muted autoplay YouTube with hidden chrome and click-only play/pause;
          native 1:1 mode for media embeds; scaled 1040px virtual wrapper for desktop webpages */}
      {embed && embedUrl ? (
        embedFit === "loop-video" ? (
          <div
            className={[
              "group/vid absolute inset-0 z-[2] overflow-hidden transition-opacity duration-500",
              revealLive ? "opacity-100" : "opacity-0",
              interactive && revealLive ? "pointer-events-auto" : "pointer-events-none",
            ].join(" ")}
          >
            <iframe
              ref={iframeRef}
              src={embedUrl}
              title={title}
              loading="eager"
              onLoad={() => {
                setIframeReady(true);
                setPaused(false);
              }}
              allow="autoplay; encrypted-media; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              className="pointer-events-none block h-full w-full scale-[1.06] border-0 bg-[#06060a]"
            />
            <button
              type="button"
              onClick={toggleLoopPlayback}
              aria-label={paused ? `Play ${title}` : `Pause ${title}`}
              aria-pressed={paused}
              className="absolute inset-0 z-[5] flex cursor-pointer items-center justify-center border-0 bg-transparent focus:outline-none"
            >
              <span
                className={[
                  "flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white backdrop-blur-sm transition-opacity duration-200",
                  paused ? "opacity-95" : "opacity-0 group-hover/vid:opacity-85",
                ].join(" ")}
              >
                {paused ? (
                  <svg viewBox="0 0 24 24" className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                    <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
                  </svg>
                )}
              </span>
            </button>
          </div>
        ) : embedFit === "native" ? (
          <div
            className={[
              "absolute inset-0 z-[2] transition-opacity duration-500",
              revealLive ? "opacity-100" : "opacity-0",
              interactive && revealLive ? "pointer-events-auto" : "pointer-events-none",
            ].join(" ")}
          >
            <iframe
              ref={iframeRef}
              src={embedUrl}
              title={title}
              loading="eager"
              onLoad={() => setIframeReady(true)}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              referrerPolicy="strict-origin-when-cross-origin"
              className="block h-full w-full border-0 bg-[#06060a]"
            />
          </div>
        ) : (
          <div
            style={{
              width: `${virtualWidth}px`,
              height: `${virtualHeight}px`,
              transform: `scale(${scale})`,
              transformOrigin: "0 0",
              overflowY: pageOffsetY ? "auto" : undefined,
              scrollbarWidth: pageOffsetY ? "none" : undefined,
            }}
            className={[
              "absolute top-0 left-0 z-[2] transition-opacity duration-500",
              revealLive ? "opacity-100" : "opacity-0",
              interactive && revealLive ? "pointer-events-auto" : "pointer-events-none",
            ].join(" ")}
          >
            <iframe
              ref={iframeRef}
              src={embedUrl}
              title={title}
              loading="eager"
              onLoad={() => setIframeReady(true)}
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation"
              style={pageOffsetY ? { height: virtualHeight + pageOffsetY } : undefined}
              className="block h-full w-full border-0 bg-[#06060a]"
            />
          </div>
        )
      ) : null}

      {/* Progressive diffusion denoising canvas overlay */}
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        aria-hidden="true"
        className={[
          "pointer-events-none absolute inset-0 z-[3] h-full w-full object-cover transition-opacity duration-500",
          revealLive ? "opacity-0" : "opacity-100",
        ].join(" ")}
      />

      {/* Subtle physical surface finish matching the exhibition mount (never blocks clicks) */}
      {(hideOverlayWhenLive || surface === "film" || surface === "mirror") && revealLive ? null : (
        <div
          aria-hidden="true"
          className={[
            "pointer-events-none absolute inset-0 z-[4] transition-opacity duration-500",
            interactive && revealLive ? "opacity-45" : "opacity-100",
          ].join(" ")}
          style={{
            background:
              surface === "crt"
                ? [
                    "repeating-linear-gradient(0deg, rgba(0,0,0,0.14) 0px, rgba(0,0,0,0.14) 1px, transparent 1px, transparent 3px)",
                    "linear-gradient(128deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.025) 26%, transparent 46%, transparent 100%)",
                    "radial-gradient(ellipse 92% 88% at 50% 50%, transparent 66%, rgba(0,0,0,0.48) 100%)",
                  ].join(", ")
                : surface === "canvas"
                  ? [
                      "linear-gradient(135deg, rgba(255,248,230,0.07) 0%, rgba(255,255,255,0.015) 28%, transparent 52%)",
                      "radial-gradient(ellipse 96% 94% at 50% 50%, transparent 72%, rgba(0,0,0,0.34) 100%)",
                    ].join(", ")
                  : surface === "vocal"
                    ? [
                        "linear-gradient(124deg, rgba(255,220,190,0.07) 0%, rgba(255,255,255,0.015) 26%, transparent 50%)",
                        "radial-gradient(ellipse 95% 92% at 50% 50%, transparent 72%, rgba(16,8,14,0.34) 100%)",
                      ].join(", ")
                    : [
                        "linear-gradient(140deg, rgba(255,255,255,0.05) 0%, transparent 32%)",
                        "radial-gradient(ellipse 96% 94% at 50% 50%, transparent 76%, rgba(0,0,0,0.24) 100%)",
                      ].join(", "),
          }}
        />
      )}
    </div>
  );
}
