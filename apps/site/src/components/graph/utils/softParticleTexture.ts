import * as THREE from "three";

/**
 * Creates a Gaussian falloff texture for soft cloud particles.
 * Radial gradient: solid center fading to fully transparent at edges.
 *
 * Textures are cached by size — multiple layers sharing the same size
 * reuse one GPU upload instead of creating duplicates.
 */

const textureCache = new Map<number, THREE.Texture>();

export function createSoftParticleTexture(size = 128): THREE.Texture {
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

  gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
  gradient.addColorStop(0.3, "rgba(255, 255, 255, 0.6)");
  gradient.addColorStop(0.6, "rgba(255, 255, 255, 0.15)");
  gradient.addColorStop(1, "rgba(255, 255, 255, 0)");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  textureCache.set(size, texture);
  return texture;
}
