import * as THREE from "three";
import type { GraphNode } from "../types";
import { COLORS } from "../utils/colors";
import { createSoftParticleTexture } from "../utils/softParticleTexture";

/**
 * Layer 3: Individual node point sprites (the sparkle).
 *
 * Small bright teal dots scattered throughout the cloud.
 * Higher opacity than cloud particles — visible as individual points.
 * ONE draw call via THREE.Points.
 */

const NODE_SIZE = 0.35;
const NODE_OPACITY = 0.15;

export class NodeLayer {
  private points: THREE.Points | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.PointsMaterial | null = null;
  private texture: THREE.Texture | null = null;

  constructor(private scene: THREE.Scene) {}

  update(nodes: GraphNode[]): void {
    this.dispose();

    if (nodes.length === 0) return;

    const positions = new Float32Array(nodes.length * 3);
    for (let i = 0; i < nodes.length; i++) {
      positions[i * 3] = nodes[i].x;
      positions[i * 3 + 1] = nodes[i].y;
      positions[i * 3 + 2] = nodes[i].z;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );
    this.geometry.computeBoundingSphere();

    this.texture = createSoftParticleTexture(64);

    this.material = new THREE.PointsMaterial({
      color: new THREE.Color(COLORS.nodeTeal),
      size: NODE_SIZE,
      sizeAttenuation: true,
      map: this.texture,
      transparent: true,
      opacity: NODE_OPACITY,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.renderOrder = 2;
    this.scene.add(this.points);
  }

  setVisibility(opacity: number): void {
    if (this.material) {
      this.material.opacity = opacity * NODE_OPACITY;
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
    // Texture is cached/shared — don't dispose it here
    this.texture = null;
  }
}
