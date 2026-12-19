"use client";

import { useEffect, useRef, useCallback } from "react";

/* ── deterministic integer hash ────────────────────────────── */
function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

/* ── smoothstep-interpolated value noise ───────────────────── */
function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  return (
    hash(ix, iy) * (1 - sx) * (1 - sy) +
    hash(ix + 1, iy) * sx * (1 - sy) +
    hash(ix, iy + 1) * (1 - sx) * sy +
    hash(ix + 1, iy + 1) * sx * sy
  );
}

/** 2-octave fractal brownian motion */
function fbm2(x: number, y: number): number {
  return smoothNoise(x, y) * 0.6 + smoothNoise(x * 2.1, y * 2.1) * 0.4;
}

/**
 * Full-viewport atmospheric background.
 * Renders a low-frequency 2D noise field with vignette and sparse particles.
 * Paints once on mount (+ resize). Very slow CSS drift for ambient motion.
 */
export function DeepField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Render at reduced resolution — bilinear upscale gives soft look
    const scale = 0.4;
    const w = Math.ceil(window.innerWidth * scale);
    const h = Math.ceil(window.innerHeight * scale);
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const imageData = ctx.createImageData(w, h);
    const px = imageData.data;

    // Tint: desaturated navy, cooler than anything in the warm palette.
    // Temperature separation: warm gold reserved for graph/accents.
    const tintR = 20, tintG = 34, tintB = 58;

    const freq = 3.5; // large spatial wavelength, more visible variation
    const seed = 50.3;

    for (let py = 0; py < h; py++) {
      const ny = (py / h) * freq + seed;
      for (let pxx = 0; pxx < w; pxx++) {
        const nx = (pxx / w) * freq + seed + 7.1;
        const n = fbm2(nx, ny);
        const a = n * 0.3; // max ~30% opacity — subtle but perceptible

        const i = (py * w + pxx) * 4;
        px[i] = tintR;
        px[i + 1] = tintG;
        px[i + 2] = tintB;
        px[i + 3] = (a * 255) | 0;
      }
    }

    // Sparse, barely-visible particles — ambient medium floor
    const count = Math.ceil(w * h * 0.0006);
    for (let p = 0; p < count; p++) {
      const x = (hash(p, 999) * w) | 0;
      const y = (hash(p, 1337) * h) | 0;
      const i = (y * w + x) * 4;
      px[i] = 30;
      px[i + 1] = 42;
      px[i + 2] = 62;
      px[i + 3] = Math.min(255, px[i + 3] + 24 + ((hash(p, 42) * 18) | 0));
    }

    ctx.putImageData(imageData, 0, 0);
  }, []);

  useEffect(() => {
    paint();
    window.addEventListener("resize", paint);
    return () => window.removeEventListener("resize", paint);
  }, [paint]);

  return (
    <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
      {/* Noise field — slow drift via CSS */}
      <canvas
        ref={canvasRef}
        className="deep-field absolute inset-0 w-full h-full"
        style={{
          animation: "deep-drift 180s linear infinite alternate",
          transform: "scale(1.08)",
        }}
      />
      {/* Vignette — darker edges, slightly lighter center */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 70% at 50% 45%, transparent 0%, rgba(4,4,8,0.5) 100%)",
        }}
      />
    </div>
  );
}
