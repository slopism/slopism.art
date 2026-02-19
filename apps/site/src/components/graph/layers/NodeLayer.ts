import * as THREE from "three";
import type { GraphNode, OctreeCellPosition } from "../types";
import { COLORS } from "../utils/colors";
import { createSoftParticleTexture } from "../utils/softParticleTexture";

/**
 * Layer 3: Individual node point sprites (the sparkle).
 *
 * Small bright teal dots scattered throughout the cloud.
 * Higher opacity than cloud particles — visible as individual points.
 *
 * Pre-allocates a max-sized buffer once. Updates only write new
 * positions and adjust the draw range — no geometry disposal/recreation.
 *
 * ONE draw call via THREE.Points.
 */

/** Max nodes we'll ever render. */
const MAX_NODES = 120_000;
const BASE_NODE_SIZE = 1.2;
const NODE_OPACITY = 0.85;
const FADE_IN_SPEED = 1.8; // match impostor fade

export class NodeLayer {
  private points: THREE.Points | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.PointsMaterial | null = null;
  private texture: THREE.Texture | null = null;
  private positionAttr: THREE.BufferAttribute | null = null;
  private lastExtent = 0;
  private fadeProgress = 0;
  private hasRendered = false;

  constructor(private scene: THREE.Scene) {}

  update(nodes: GraphNode[]): void {
    if (nodes.length === 0) {
      if (this.geometry) this.geometry.setDrawRange(0, 0);
      return;
    }

    // Ensure GPU objects exist (created once, reused forever)
    if (!this.geometry) this.initGeometry();

    const buf = (this.positionAttr!.array as Float32Array);
    const count = Math.min(nodes.length, MAX_NODES);

    // Compute extent to scale node size
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < count; i++) {
      const n = nodes[i];
      if (n.x < minX) minX = n.x;
      if (n.x > maxX) maxX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.y > maxY) maxY = n.y;
      if (n.z < minZ) minZ = n.z;
      if (n.z > maxZ) maxZ = n.z;
    }
    const extent = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);

    // Fill position buffer
    for (let i = 0; i < count; i++) {
      buf[i * 3] = nodes[i].x;
      buf[i * 3 + 1] = nodes[i].y;
      buf[i * 3 + 2] = nodes[i].z;
    }

    this.positionAttr!.needsUpdate = true;
    this.geometry!.setDrawRange(0, count);

    // Update material size if extent changed significantly
    if (this.material && Math.abs(extent - this.lastExtent) > this.lastExtent * 0.3) {
      const scaleFactor = Math.max(1, extent / 80);
      this.material.size = BASE_NODE_SIZE * scaleFactor;
    }
    this.lastExtent = extent;

    this.geometry!.computeBoundingSphere();
  }

  /** Create GPU objects once. Buffer is max-sized, draw range controls visibility. */
  private initGeometry(): void {
    const buf = new Float32Array(MAX_NODES * 3);
    this.positionAttr = new THREE.BufferAttribute(buf, 3);
    this.positionAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", this.positionAttr);
    this.geometry.setDrawRange(0, 0);

    this.texture = createSoftParticleTexture(64);

    this.material = new THREE.PointsMaterial({
      color: new THREE.Color(COLORS.nodeTeal),
      size: BASE_NODE_SIZE,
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

  /** Direct path for octree positions — no GraphNode conversion needed. */
  updateFromPositions(positions: OctreeCellPosition[]): void {
    if (positions.length < 100) {
      // Skip sparse initial loads — avoid scattered dots before dense data arrives
      if (this.geometry) this.geometry.setDrawRange(0, 0);
      return;
    }

    if (!this.geometry) this.initGeometry();

    // Start fade-in on first real render
    if (!this.hasRendered) {
      this.hasRendered = true;
      this.fadeProgress = 0;
      if (this.material) this.material.opacity = 0;
    }

    const buf = (this.positionAttr!.array as Float32Array);
    const count = Math.min(positions.length, MAX_NODES);

    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < count; i++) {
      const p = positions[i];
      buf[i * 3] = p.x;
      buf[i * 3 + 1] = p.y;
      buf[i * 3 + 2] = p.z;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const extent = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);

    this.positionAttr!.needsUpdate = true;
    this.geometry!.setDrawRange(0, count);

    if (this.material && Math.abs(extent - this.lastExtent) > this.lastExtent * 0.3) {
      const scaleFactor = Math.max(1, extent / 80);
      this.material.size = BASE_NODE_SIZE * scaleFactor;
    }
    this.lastExtent = extent;
    this.geometry!.computeBoundingSphere();
  }

  /** Call each frame to drive fade-in animation. */
  animate(delta: number): void {
    if (this.fadeProgress >= 1 || !this.material || !this.hasRendered) return;
    this.fadeProgress = Math.min(1, this.fadeProgress + delta * FADE_IN_SPEED);
    this.material.opacity = this.fadeProgress * NODE_OPACITY;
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
    this.positionAttr = null;
    this.material?.dispose();
    this.material = null;
    this.texture = null;
    this.lastExtent = 0;
  }
}
