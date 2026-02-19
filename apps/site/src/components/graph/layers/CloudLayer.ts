import * as THREE from "three";
import type { GraphNode, OctreeCell } from "../types";
import { COLORS } from "../utils/colors";
import { createSoftParticleTexture } from "../utils/softParticleTexture";
import { mulberry32, gaussianSample } from "../utils/prng";

/**
 * Layer 1: The dark amorphous cloud (the slop).
 *
 * Soft particle accumulation — each graph node spawns ~25 cloud particles
 * around it. Thousands of large, nearly-transparent point sprites overlap
 * into an opaque organic shape. ONE draw call via THREE.Points.
 */

const CLOUD_PARTICLES_PER_NODE = 25;
const CLOUD_JITTER = 4.5;
const PARTICLE_SIZE = 45;
const PARTICLE_OPACITY = 0.016;

export class CloudLayer {
  private points: THREE.Points | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.PointsMaterial | null = null;
  private texture: THREE.Texture | null = null;

  constructor(private scene: THREE.Scene) {}

  update(nodes: GraphNode[]): void {
    this.dispose();

    const rng = mulberry32(1337);
    const totalParticles = nodes.length * CLOUD_PARTICLES_PER_NODE;
    const positions = new Float32Array(totalParticles * 3);

    let idx = 0;
    for (const node of nodes) {
      for (let p = 0; p < CLOUD_PARTICLES_PER_NODE; p++) {
        const jitter = CLOUD_JITTER * (0.5 + node.localDensity * 0.5);
        positions[idx * 3] = node.x + gaussianSample(rng) * jitter;
        positions[idx * 3 + 1] = node.y + gaussianSample(rng) * jitter;
        positions[idx * 3 + 2] = node.z + gaussianSample(rng) * jitter;
        idx++;
      }
    }

    this.buildPoints(positions);
  }

  private buildPoints(positions: Float32Array): void {
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );

    this.texture = createSoftParticleTexture(128);

    this.material = new THREE.PointsMaterial({
      color: new THREE.Color(COLORS.cloudTeal),
      size: PARTICLE_SIZE,
      sizeAttenuation: true,
      map: this.texture,
      transparent: true,
      opacity: PARTICLE_OPACITY,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });

    this.geometry.computeBoundingSphere();

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.renderOrder = 0;
    this.scene.add(this.points);
  }

  /**
   * Generate cloud particles from octree cells.
   * Each cell's centroid + spread defines a Gaussian cloud region.
   * Particle count scales with nodeCount.
   */
  updateFromOctree(cells: OctreeCell[]): void {
    this.dispose();

    const rng = mulberry32(1337);
    const particlesPerNode = CLOUD_PARTICLES_PER_NODE;

    // Calculate total particles across all cells
    let totalParticles = 0;
    for (const cell of cells) {
      totalParticles += cell.nodeCount * particlesPerNode;
    }

    // Cap at a reasonable maximum
    const maxParticles = 200_000;
    const scale = totalParticles > maxParticles ? maxParticles / totalParticles : 1;
    const actualTotal = Math.min(totalParticles, maxParticles);

    const positions = new Float32Array(actualTotal * 3);
    let idx = 0;

    for (const cell of cells) {
      const count = Math.round(cell.nodeCount * particlesPerNode * scale);
      const spread = Math.max(cell.spread, 1);

      for (let p = 0; p < count && idx < actualTotal; p++) {
        positions[idx * 3] = cell.centroid.x + gaussianSample(rng) * spread;
        positions[idx * 3 + 1] = cell.centroid.y + gaussianSample(rng) * spread;
        positions[idx * 3 + 2] = cell.centroid.z + gaussianSample(rng) * spread;
        idx++;
      }
    }

    this.buildPoints(positions.subarray(0, idx * 3));
  }

  setVisibility(opacity: number): void {
    if (this.material) {
      this.material.opacity = opacity * PARTICLE_OPACITY;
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
