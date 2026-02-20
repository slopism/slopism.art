import * as THREE from "three";
import type { OctreeCellPosition } from "../types";
import { createSoftParticleTexture } from "../utils/softParticleTexture";
import { COLORS } from "../utils/colors";

/**
 * Layer 2: Bright boundary dots.
 *
 * Renders tiny cyan-white dots along the silhouette of the graph mass.
 * Boundary = low kNN degree (fewer neighbors = geometric edge) OR
 * the octree isBoundary flag. AdditiveBlending makes them sparkle.
 *
 * Built ONCE. One draw call via THREE.Points.
 */

const DOT_SIZE = 0.30;
const DOT_OPACITY = 0.75;
const FADE_IN_SPEED = 1.5;
/** Points with degree below this fraction of K are considered boundary. */
const BOUNDARY_DEGREE_RATIO = 0.6;

const DOT_R = ((COLORS.nodeTeal >> 16) & 0xff) / 255;
const DOT_G = ((COLORS.nodeTeal >> 8) & 0xff) / 255;
const DOT_B = (COLORS.nodeTeal & 0xff) / 255;

export class BoundaryDotsLayer {
  private points: THREE.Points | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.PointsMaterial | null = null;
  private built = false;
  private fadeProgress = 0;

  constructor(private scene: THREE.Scene) {}

  /**
   * Build dot geometry once from octree positions + kNN degrees.
   * Filters to boundary points only.
   */
  buildFromPositions(
    positions: OctreeCellPosition[],
    degrees: Uint16Array,
    k: number,
  ): void {
    if (this.built || positions.length < 1000) return;
    this.built = true;

    const degreeThreshold = Math.floor(k * BOUNDARY_DEGREE_RATIO);

    // Collect boundary point indices
    const boundaryIndices: number[] = [];
    for (let i = 0; i < positions.length; i++) {
      if (positions[i].isBoundary || degrees[i] < degreeThreshold) {
        boundaryIndices.push(i);
      }
    }

    if (boundaryIndices.length === 0) return;

    const count = boundaryIndices.length;
    const posBuf = new Float32Array(count * 3);

    for (let b = 0; b < count; b++) {
      const p = positions[boundaryIndices[b]];
      posBuf[b * 3] = p.x;
      posBuf[b * 3 + 1] = p.y;
      posBuf[b * 3 + 2] = p.z;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(posBuf, 3));
    this.geometry.computeBoundingSphere();

    this.material = new THREE.PointsMaterial({
      color: new THREE.Color(DOT_R, DOT_G, DOT_B),
      size: DOT_SIZE,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0, // fade in from 0
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      map: createSoftParticleTexture(64),
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.renderOrder = 2;
    this.points.frustumCulled = false;
    this.scene.add(this.points);
  }

  /** Per-frame fade-in. No-op after complete. */
  animate(delta: number): void {
    if (this.fadeProgress >= 1 || !this.material) return;
    this.fadeProgress = Math.min(1, this.fadeProgress + delta * FADE_IN_SPEED);
    this.material.opacity = this.fadeProgress * DOT_OPACITY;
  }

  setVisibility(opacity: number): void {
    if (this.material) {
      this.material.opacity = opacity * DOT_OPACITY;
    }
  }

  dispose(): void {
    if (this.points) {
      this.scene.remove(this.points);
      this.points = null;
    }
    this.geometry?.dispose();
    this.geometry = null;
    this.material?.dispose();
    this.material = null;
    this.built = false;
  }
}
