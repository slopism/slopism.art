import * as THREE from "three";

/**
 * Creates a solid-center particle texture with steep edge falloff.
 * Wide opaque center → sharp fade at boundary.
 * Many small particles with this texture accumulate into solid mass.
 *
 * Cached by size — shared across layers.
 */

const textureCache = new Map<number, THREE.Texture>();

export function createSolidParticleTexture(size = 128): THREE.Texture {
  const cached = textureCache.get(size);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const center = size / 2;
  const gradient = ctx.createRadialGradient(
    center,
    center,
    0,
    center,
    center,
    center,
  );

  // Wide solid center, steep falloff at edge
  gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
  gradient.addColorStop(0.5, "rgba(255, 255, 255, 1)");
  gradient.addColorStop(0.75, "rgba(255, 255, 255, 0.4)");
  gradient.addColorStop(0.9, "rgba(255, 255, 255, 0.05)");
  gradient.addColorStop(1, "rgba(255, 255, 255, 0)");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  textureCache.set(size, texture);
  return texture;
}
