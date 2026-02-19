import * as THREE from "three";
import type { GraphNode } from "../types";
import { COLORS } from "../utils/colors";
import { createSoftParticleTexture } from "../utils/softParticleTexture";

/**
 * Layer 1: The dark amorphous cloud (the slop).
 *
 * Soft particle accumulation — thousands of large, nearly-transparent
 * point sprites overlapping into an opaque organic shape.
 * ONE draw call via THREE.Points + BufferGeometry.
 */
export class CloudLayer {
  private points: THREE.Points | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.PointsMaterial | null = null;
  private texture: THREE.Texture | null = null;

  constructor(private scene: THREE.Scene) {}

  update(nodes: GraphNode[]): void {
    this.dispose();

    const count = nodes.length;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = nodes[i].x;
      positions[i * 3 + 1] = nodes[i].y;
      positions[i * 3 + 2] = nodes[i].z;

      // Sparser regions → slightly larger particles, dense → slightly smaller
      const density = nodes[i].localDensity;
      sizes[i] = 8 + (1 - density) * 12;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );
    this.geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));

    this.texture = createSoftParticleTexture(128);

    const color = new THREE.Color(COLORS.cloudTeal);

    this.material = new THREE.PointsMaterial({
      color,
      size: 12,
      sizeAttenuation: true,
      map: this.texture,
      transparent: true,
      opacity: 0.04,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.renderOrder = 0;
    this.scene.add(this.points);
  }

  setVisibility(opacity: number): void {
    if (this.material) {
      this.material.opacity = opacity * 0.04;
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
    this.texture?.dispose();
    this.texture = null;
  }
}
