import * as THREE from "three";
import type { LayerControlValue } from "../../controls/layerControls";

export function createVolumeTexture(grid: {
  size: number;
  flux: Float32Array;
  branchiness: Float32Array;
  curation: Float32Array;
}): THREE.Data3DTexture {
  const total = grid.size * grid.size * grid.size;
  const data = new Uint8Array(total * 4);
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    const flux = Math.sqrt(clamp(grid.flux[i], 0, 1));
    const branch = clamp(grid.branchiness[i], 0, 1);
    const curation = clamp(grid.curation[i], 0, 1);
    data[o] = Math.round(flux * 255);
    data[o + 1] = Math.round(branch * 255);
    data[o + 2] = Math.round(curation * 255);
    data[o + 3] = 255;
  }

  const texture = new THREE.Data3DTexture(data, grid.size, grid.size, grid.size);
  texture.format = THREE.RGBAFormat;
  texture.type = THREE.UnsignedByteType;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.wrapR = THREE.ClampToEdgeWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

export function downsampleUniform<T>(items: T[], target: number): T[] {
  if (items.length <= target) return [...items];
  const stride = Math.max(1, Math.floor(items.length / target));
  const sampled: T[] = [];
  for (let i = 0; i < items.length && sampled.length < target; i += stride) {
    sampled.push(items[i]);
  }
  return sampled;
}

export function toNumber(value: LayerControlValue, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return value;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
