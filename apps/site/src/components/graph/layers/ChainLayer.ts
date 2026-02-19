import * as THREE from "three";
import type { GraphNode } from "../types";
import { COLORS } from "../utils/colors";
import { createSoftParticleTexture } from "../utils/softParticleTexture";

/**
 * Layer 4: The golden chain (the signal).
 *
 * Tiny gold node dots + thin gold line segments + traveling light pulse.
 * The pulse is a soft glowing sprite, not a solid sphere — feels like
 * light moving along the path. Bloom makes it glow.
 */
export class ChainLayer {
  private nodePoints: THREE.Points | null = null;
  private nodeGeometry: THREE.BufferGeometry | null = null;
  private nodeMaterial: THREE.PointsMaterial | null = null;
  private nodeTexture: THREE.Texture | null = null;
  private edgeLine: THREE.LineSegments | null = null;
  private edgeGeometry: THREE.BufferGeometry | null = null;
  private edgeMaterial: THREE.LineBasicMaterial | null = null;
  // Pulse is a single-point sprite, not a mesh — looks like light
  private pulsePoints: THREE.Points | null = null;
  private pulseGeometry: THREE.BufferGeometry | null = null;
  private pulseMaterial: THREE.PointsMaterial | null = null;
  private pulseTexture: THREE.Texture | null = null;
  private chainPositions: Float32Array | null = null;
  private pulseProgress = 0;

  constructor(private scene: THREE.Scene) {}

  update(chainNodeIds: string[], nodeMap: Map<string, GraphNode>): void {
    this.dispose();

    const chainNodes = chainNodeIds
      .map((id) => nodeMap.get(id))
      .filter((n): n is GraphNode => n != null);

    if (chainNodes.length === 0) return;

    const count = chainNodes.length;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = chainNodes[i].x;
      positions[i * 3 + 1] = chainNodes[i].y;
      positions[i * 3 + 2] = chainNodes[i].z;
    }
    this.chainPositions = positions;

    // Tiny gold node dots
    this.nodeGeometry = new THREE.BufferGeometry();
    this.nodeGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );

    this.nodeTexture = createSoftParticleTexture(64);

    this.nodeMaterial = new THREE.PointsMaterial({
      color: new THREE.Color(COLORS.gold),
      size: 0.8,
      sizeAttenuation: true,
      map: this.nodeTexture,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.nodePoints = new THREE.Points(this.nodeGeometry, this.nodeMaterial);
    this.nodePoints.renderOrder = 10;
    this.scene.add(this.nodePoints);

    // Thin gold line segments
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
        color: new THREE.Color(COLORS.goldDim),
        transparent: true,
        opacity: 0.2,
      });

      this.edgeLine = new THREE.LineSegments(
        this.edgeGeometry,
        this.edgeMaterial,
      );
      this.edgeLine.renderOrder = 9;
      this.scene.add(this.edgeLine);
    }

    // Traveling light pulse — soft glowing sprite, not a solid ball
    this.pulseTexture = createSoftParticleTexture(128);
    this.pulseGeometry = new THREE.BufferGeometry();
    this.pulseGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3),
    );

    this.pulseMaterial = new THREE.PointsMaterial({
      color: new THREE.Color(COLORS.gold),
      size: 1.5,
      sizeAttenuation: true,
      map: this.pulseTexture,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.pulsePoints = new THREE.Points(
      this.pulseGeometry,
      this.pulseMaterial,
    );
    this.pulsePoints.renderOrder = 11;
    this.scene.add(this.pulsePoints);
    this.pulseProgress = 0;
  }

  /** Advance the traveling light along the chain. Called each frame. */
  animate(deltaSeconds: number): void {
    if (
      !this.pulsePoints ||
      !this.chainPositions ||
      this.chainPositions.length < 6
    )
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

    this.pulsePoints.position.set(x, y, z);

    // Gentle brightness pulsing
    if (this.pulseMaterial) {
      this.pulseMaterial.opacity =
        0.8 + Math.sin(this.pulseProgress * Math.PI * 6) * 0.2;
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
    if (this.pulsePoints) {
      this.scene.remove(this.pulsePoints);
      this.pulsePoints = null;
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
    this.pulseGeometry?.dispose();
    this.pulseGeometry = null;
    this.pulseMaterial?.dispose();
    this.pulseMaterial = null;
    this.pulseTexture?.dispose();
    this.pulseTexture = null;
    this.chainPositions = null;
  }
}
