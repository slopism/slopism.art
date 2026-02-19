import * as THREE from "three";
import type { OctreeCellPosition } from "../types";
import { buildGridKnn } from "../utils/gridKnn";
import { mulberry32 } from "../utils/prng";

/**
 * Layer 0: Dark fibrous fan mass.
 *
 * Takes ~9000 octree positions, computes kNN neighbors, draws straight
 * line segments between them. Overlapping fans create the dark textured
 * mass from the reference images. NormalBlending prevents center blowout.
 *
 * Built ONCE. Never rebuilds. One draw call via THREE.LineSegments.
 */

const K_NEIGHBORS = 12;
const FAN_OPACITY = 0.5;
const FADE_IN_SPEED = 1.5;
const SEED = 42;

// Dark teal-blue — visible against background (0x0a0a0f) but still subdued
const BASE_R = 0x12 / 255;
const BASE_G = 0x28 / 255;
const BASE_B = 0x30 / 255;

export class FanMassLayer {
  private lines: THREE.LineSegments | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.LineBasicMaterial | null = null;
  private built = false;
  private fadeProgress = 0;
  private knnResult: { degrees: Uint16Array } | null = null;

  constructor(private scene: THREE.Scene) {}

  /** Build fan geometry once from octree positions. Waits for enough data, then locks. */
  buildFromPositions(positions: OctreeCellPosition[]): void {
    if (this.built || positions.length < 1000) return;
    this.built = true;

    const count = positions.length;
    const rng = mulberry32(SEED);

    // Pack into flat Float32Array for kNN
    const posFlat = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      posFlat[i * 3] = positions[i].x;
      posFlat[i * 3 + 1] = positions[i].y;
      posFlat[i * 3 + 2] = positions[i].z;
    }

    // Compute kNN — ~15ms for 9000 points
    const knn = buildGridKnn(posFlat, count, K_NEIGHBORS);
    this.knnResult = knn;

    // Find max degree for brightness scaling
    let maxDeg = 1;
    for (let i = 0; i < count; i++) {
      if (knn.degrees[i] > maxDeg) maxDeg = knn.degrees[i];
    }

    // Build LineSegments geometry: 2 vertices per pair
    const vertCount = knn.pairCount * 2;
    const posBuf = new Float32Array(vertCount * 3);
    const colBuf = new Float32Array(vertCount * 3);

    for (let p = 0; p < knn.pairCount; p++) {
      const i = knn.pairs[p * 2];
      const j = knn.pairs[p * 2 + 1];

      // Positions
      posBuf[p * 6] = posFlat[i * 3];
      posBuf[p * 6 + 1] = posFlat[i * 3 + 1];
      posBuf[p * 6 + 2] = posFlat[i * 3 + 2];
      posBuf[p * 6 + 3] = posFlat[j * 3];
      posBuf[p * 6 + 4] = posFlat[j * 3 + 1];
      posBuf[p * 6 + 5] = posFlat[j * 3 + 2];

      // Per-line brightness: interior hubs darker, boundary brighter
      const degI = knn.degrees[i] / maxDeg;
      const degJ = knn.degrees[j] / maxDeg;
      const hubBright = 0.5 + 0.5 * (1 - (degI + degJ) * 0.5);
      const lineJitter = 0.85 + rng() * 0.3; // per-line random +-15%
      const brightness = hubBright * lineJitter;

      // Source vertex slightly brighter, target slightly dimmer
      const srcB = brightness * 1.1;
      const tgtB = brightness * 0.9;

      colBuf[p * 6] = BASE_R * srcB;
      colBuf[p * 6 + 1] = BASE_G * srcB;
      colBuf[p * 6 + 2] = BASE_B * srcB;
      colBuf[p * 6 + 3] = BASE_R * tgtB;
      colBuf[p * 6 + 4] = BASE_G * tgtB;
      colBuf[p * 6 + 5] = BASE_B * tgtB;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(posBuf, 3));
    this.geometry.setAttribute("color", new THREE.BufferAttribute(colBuf, 3));
    this.geometry.setDrawRange(0, vertCount);
    this.geometry.computeBoundingSphere();

    this.material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0, // fade in from 0
      blending: THREE.NormalBlending,
      depthWrite: false,
    });

    this.lines = new THREE.LineSegments(this.geometry, this.material);
    this.lines.renderOrder = 0;
    this.lines.frustumCulled = false;
    this.scene.add(this.lines);
  }

  /** Get kNN degrees for boundary detection. Null until built. */
  getKnnResult(): { degrees: Uint16Array } | null {
    return this.knnResult;
  }

  /** Per-frame fade-in. No-op after complete. */
  animate(delta: number): void {
    if (this.fadeProgress >= 1 || !this.material) return;
    this.fadeProgress = Math.min(1, this.fadeProgress + delta * FADE_IN_SPEED);
    this.material.opacity = this.fadeProgress * FAN_OPACITY;
  }

  setVisibility(opacity: number): void {
    if (this.material) {
      this.material.opacity = opacity * FAN_OPACITY;
    }
  }

  dispose(): void {
    if (this.lines) {
      this.scene.remove(this.lines);
      this.lines = null;
    }
    this.geometry?.dispose();
    this.geometry = null;
    this.material?.dispose();
    this.material = null;
    this.knnResult = null;
    this.built = false;
  }
}
