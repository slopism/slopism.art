import * as THREE from "three";
import type { GraphNode, OctreeCellPosition } from "../types";
import { COLORS } from "../utils/colors";
import { createSolidParticleTexture } from "../utils/solidParticleTexture";

/**
 * Layer 1: The dark amorphous cloud (the slop).
 *
 * Each real position IS a cloud particle — rendered as a large, soft,
 * low-opacity point sprite. Overlapping sprites create the amorphous
 * cloud effect. No jitter, no RNG, no gaussian sampling.
 *
 * This means the cloud exactly follows the data topology. When you
 * zoom in, the cloud resolves into the actual node positions.
 *
 * Pre-allocates a max-sized buffer. Updates are a simple memcpy.
 * ONE draw call via THREE.Points.
 */

const MAX_CLOUD_PARTICLES = 120_000;
const BASE_PARTICLE_SIZE = 45;
const BASE_OPACITY = 0.4;

export class CloudLayer {
  private points: THREE.Points | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.PointsMaterial | null = null;
  private texture: THREE.Texture | null = null;
  private positionAttr: THREE.BufferAttribute | null = null;
  private baseOpacity = BASE_OPACITY;
  private lastExtent = 0;

  constructor(private scene: THREE.Scene) {}

  /** Update cloud from GraphNode array (used by setData for mock). */
  update(nodes: GraphNode[]): void {
    if (nodes.length === 0) {
      if (this.geometry) this.geometry.setDrawRange(0, 0);
      return;
    }
    if (!this.geometry) this.initGeometry();

    const buf = (this.positionAttr!.array as Float32Array);
    const count = Math.min(nodes.length, MAX_CLOUD_PARTICLES);

    for (let i = 0; i < count; i++) {
      buf[i * 3] = nodes[i].x;
      buf[i * 3 + 1] = nodes[i].y;
      buf[i * 3 + 2] = nodes[i].z;
    }

    this.positionAttr!.needsUpdate = true;
    this.geometry!.setDrawRange(0, count);
    this.updateSize(nodes as unknown as { x: number; y: number; z: number }[], count);
  }

  /** Direct path for octree positions — just copy xyz, zero computation. */
  updateFromPositions(positions: OctreeCellPosition[]): void {
    if (positions.length === 0) {
      if (this.geometry) this.geometry.setDrawRange(0, 0);
      return;
    }
    if (!this.geometry) this.initGeometry();

    const buf = (this.positionAttr!.array as Float32Array);
    const count = Math.min(positions.length, MAX_CLOUD_PARTICLES);

    for (let i = 0; i < count; i++) {
      buf[i * 3] = positions[i].x;
      buf[i * 3 + 1] = positions[i].y;
      buf[i * 3 + 2] = positions[i].z;
    }

    this.positionAttr!.needsUpdate = true;
    this.geometry!.setDrawRange(0, count);
    this.updateSize(positions, count);
  }

  /** Recompute particle size when data extent changes. */
  private updateSize(points: { x: number; y: number; z: number }[], count: number): void {
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < count; i++) {
      const p = points[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const extent = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);

    if (this.material && Math.abs(extent - this.lastExtent) > this.lastExtent * 0.2) {
      const scaleFactor = Math.max(1, extent / 80);
      this.material.size = BASE_PARTICLE_SIZE * scaleFactor;
      this.lastExtent = extent;
    }
    if (this.lastExtent === 0) this.lastExtent = extent;

    this.geometry!.computeBoundingSphere();
  }

  /** Create GPU objects once. Buffer is max-sized, draw range controls visibility. */
  private initGeometry(): void {
    const buf = new Float32Array(MAX_CLOUD_PARTICLES * 3);
    this.positionAttr = new THREE.BufferAttribute(buf, 3);
    this.positionAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", this.positionAttr);
    this.geometry.setDrawRange(0, 0);

    this.texture = createSolidParticleTexture(128);
    this.baseOpacity = BASE_OPACITY;

    this.material = new THREE.PointsMaterial({
      color: new THREE.Color(COLORS.cloudTeal),
      size: BASE_PARTICLE_SIZE,
      sizeAttenuation: true,
      map: this.texture,
      transparent: true,
      opacity: BASE_OPACITY,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.renderOrder = 0;
    this.scene.add(this.points);
  }

  setVisibility(opacity: number): void {
    if (this.material) {
      this.material.opacity = opacity * this.baseOpacity;
    }
  }

  dispose(): void {
    if (this.points) {
      this.scene.remove(this.points);
      this.points = null;
    }
    this.geometry?.dispose();
    this.geometry = null;
    this.positionAttr = null;
    this.material?.dispose();
    this.material = null;
    this.texture = null;
    this.lastExtent = 0;
  }
}
