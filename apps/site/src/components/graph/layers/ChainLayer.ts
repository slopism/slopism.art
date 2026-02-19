import * as THREE from "three";
import type { GraphNode } from "../types";
import { COLORS } from "../utils/colors";
import { createSoftParticleTexture } from "../utils/softParticleTexture";

/**
 * Layer 4: The golden chain (the signal).
 *
 * SEPARATE system on top of everything. The only bright element.
 * Gold nodes (round soft particles) + gold edges (spline)
 * + traveling pulse sphere.
 *
 * Bloom threshold is set so only this layer blooms.
 */
export class ChainLayer {
  private nodePoints: THREE.Points | null = null;
  private nodeGeometry: THREE.BufferGeometry | null = null;
  private nodeMaterial: THREE.PointsMaterial | null = null;
  private nodeTexture: THREE.Texture | null = null;
  private edgeLine: THREE.Line | null = null;
  private edgeGeometry: THREE.BufferGeometry | null = null;
  private edgeMaterial: THREE.LineBasicMaterial | null = null;
  private pulse: THREE.Mesh | null = null;
  private pulseMaterial: THREE.MeshBasicMaterial | null = null;
  private chainPositions: Float32Array | null = null;
  private pulseProgress = 0;

  constructor(private scene: THREE.Scene) {}

  update(chainNodeIds: string[], nodeMap: Map<string, GraphNode>): void {
    this.dispose();

    const chainNodes = chainNodeIds
      .map((id) => nodeMap.get(id))
      .filter((n): n is GraphNode => n != null);

    if (chainNodes.length === 0) return;

    // Gold node points — round particles via texture
    const count = chainNodes.length;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = chainNodes[i].x;
      positions[i * 3 + 1] = chainNodes[i].y;
      positions[i * 3 + 2] = chainNodes[i].z;
    }
    this.chainPositions = positions;

    this.nodeGeometry = new THREE.BufferGeometry();
    this.nodeGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );

    this.nodeTexture = createSoftParticleTexture(64);

    this.nodeMaterial = new THREE.PointsMaterial({
      color: new THREE.Color(COLORS.gold),
      size: 2,
      sizeAttenuation: true,
      map: this.nodeTexture,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.nodePoints = new THREE.Points(this.nodeGeometry, this.nodeMaterial);
    this.nodePoints.renderOrder = 10;
    this.scene.add(this.nodePoints);

    // Gold edge — straight line segments between chain nodes
    if (chainNodes.length >= 2) {
      const linePositions = new Float32Array((chainNodes.length - 1) * 6);
      for (let i = 0; i < chainNodes.length - 1; i++) {
        linePositions[i * 6] = chainNodes[i].x;
        linePositions[i * 6 + 1] = chainNodes[i].y;
        linePositions[i * 6 + 2] = chainNodes[i].z;
        linePositions[i * 6 + 3] = chainNodes[i + 1].x;
        linePositions[i * 6 + 4] = chainNodes[i + 1].y;
        linePositions[i * 6 + 5] = chainNodes[i + 1].z;
      }

      this.edgeGeometry = new THREE.BufferGeometry();
      this.edgeGeometry.setAttribute(
        "position",
        new THREE.BufferAttribute(linePositions, 3),
      );
      this.edgeMaterial = new THREE.LineBasicMaterial({
        color: new THREE.Color(COLORS.gold),
        transparent: true,
        opacity: 0.9,
      });

      this.edgeLine = new THREE.LineSegments(
        this.edgeGeometry,
        this.edgeMaterial,
      );
      this.edgeLine.renderOrder = 9;
      this.scene.add(this.edgeLine);
    }

    // Traveling pulse sphere
    this.pulseMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color(COLORS.gold),
      transparent: true,
      opacity: 1.0,
    });
    const pulseGeo = new THREE.SphereGeometry(0.3, 8, 8);
    this.pulse = new THREE.Mesh(pulseGeo, this.pulseMaterial);
    this.pulse.renderOrder = 11;
    this.scene.add(this.pulse);
    this.pulseProgress = 0;
  }

  /** Advance the traveling pulse along the chain. Called each frame. */
  animate(deltaSeconds: number): void {
    if (!this.pulse || !this.chainPositions || this.chainPositions.length < 6)
      return;

    const traversalTime = 12;
    this.pulseProgress =
      (this.pulseProgress + deltaSeconds / traversalTime) % 1;

    const nodeCount = this.chainPositions.length / 3;
    const t = this.pulseProgress * (nodeCount - 1);
    const idx = Math.floor(t);
    const frac = t - idx;
    const next = Math.min(idx + 1, nodeCount - 1);

    const x =
      this.chainPositions[idx * 3] * (1 - frac) +
      this.chainPositions[next * 3] * frac;
    const y =
      this.chainPositions[idx * 3 + 1] * (1 - frac) +
      this.chainPositions[next * 3 + 1] * frac;
    const z =
      this.chainPositions[idx * 3 + 2] * (1 - frac) +
      this.chainPositions[next * 3 + 2] * frac;

    this.pulse.position.set(x, y, z);

    if (this.pulseMaterial) {
      // Gentle glow pulsing — like a firefly moving through
      this.pulseMaterial.opacity =
        0.7 + Math.sin(this.pulseProgress * Math.PI * 4) * 0.3;
    }
  }

  dispose(): void {
    if (this.nodePoints) {
      this.scene.remove(this.nodePoints);
      this.nodePoints = null;
    }
    if (this.edgeLine) {
      this.scene.remove(this.edgeLine);
      this.edgeLine = null;
    }
    if (this.pulse) {
      this.scene.remove(this.pulse);
      this.pulse.geometry.dispose();
      this.pulse = null;
    }
    this.nodeGeometry?.dispose();
    this.nodeGeometry = null;
    this.nodeMaterial?.dispose();
    this.nodeMaterial = null;
    this.nodeTexture?.dispose();
    this.nodeTexture = null;
    this.edgeGeometry?.dispose();
    this.edgeGeometry = null;
    this.edgeMaterial?.dispose();
    this.edgeMaterial = null;
    this.pulseMaterial?.dispose();
    this.pulseMaterial = null;
    this.chainPositions = null;
  }
}
