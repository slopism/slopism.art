import * as THREE from "three";
import type { GraphNode } from "../types";
import { COLORS, CHAIN_GOLD_RGB, CHAIN_DIM_RGB } from "../utils/colors";
import { createSoftParticleTexture } from "../utils/softParticleTexture";

/**
 * Layer 4: The golden chain (the signal).
 *
 * Tiny gold waypoint dots + a line that lights up as a pulse travels
 * through it. The pulse illuminates nearby segments — feels like
 * electricity or light moving through a circuit.
 */
export class ChainLayer {
  private nodePoints: THREE.Points | null = null;
  private nodeGeometry: THREE.BufferGeometry | null = null;
  private nodeMaterial: THREE.PointsMaterial | null = null;
  private nodeTexture: THREE.Texture | null = null;
  // Line with per-vertex color for illumination effect
  private edgeLine: THREE.Line | null = null;
  private edgeGeometry: THREE.BufferGeometry | null = null;
  private edgeMaterial: THREE.LineBasicMaterial | null = null;
  private edgeColors: Float32Array | null = null;
  // Pulse glow sprite
  private pulsePoints: THREE.Points | null = null;
  private pulseGeometry: THREE.BufferGeometry | null = null;
  private pulseMaterial: THREE.PointsMaterial | null = null;
  private pulseTexture: THREE.Texture | null = null;
  // Data
  private chainPositions: Float32Array | null = null;
  private chainNodeCount = 0;
  private pulseProgress = 0;
  // Per-vertex distances along the chain (0..1 normalized)
  private vertexT: Float32Array | null = null;

  constructor(private scene: THREE.Scene) {}

  update(chainNodeIds: string[], nodeMap: Map<string, GraphNode>): void {
    this.dispose();

    const chainNodes = chainNodeIds
      .map((id) => nodeMap.get(id))
      .filter((n): n is GraphNode => n != null);

    if (chainNodes.length === 0) return;

    const count = chainNodes.length;
    this.chainNodeCount = count;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = chainNodes[i].x;
      positions[i * 3 + 1] = chainNodes[i].y;
      positions[i * 3 + 2] = chainNodes[i].z;
    }
    this.chainPositions = positions;

    // Tiny gold waypoint dots
    this.nodeGeometry = new THREE.BufferGeometry();
    this.nodeGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );

    this.nodeTexture = createSoftParticleTexture(64);

    this.nodeMaterial = new THREE.PointsMaterial({
      color: new THREE.Color(COLORS.gold),
      size: 0.6,
      sizeAttenuation: true,
      map: this.nodeTexture,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.nodePoints = new THREE.Points(this.nodeGeometry, this.nodeMaterial);
    this.nodePoints.renderOrder = 10;
    this.scene.add(this.nodePoints);

    // Chain line — uses vertex colors for illumination effect
    if (count >= 2) {
      // Interpolated line for smoother path
      const segments = (count - 1) * 8;
      const linePositions = new Float32Array(segments * 3);
      this.edgeColors = new Float32Array(segments * 3);
      this.vertexT = new Float32Array(segments);

      for (let s = 0; s < segments; s++) {
        const t = s / (segments - 1);
        const nodeT = t * (count - 1);
        const idx = Math.floor(nodeT);
        const frac = nodeT - idx;
        const next = Math.min(idx + 1, count - 1);

        linePositions[s * 3] =
          positions[idx * 3] * (1 - frac) + positions[next * 3] * frac;
        linePositions[s * 3 + 1] =
          positions[idx * 3 + 1] * (1 - frac) +
          positions[next * 3 + 1] * frac;
        linePositions[s * 3 + 2] =
          positions[idx * 3 + 2] * (1 - frac) +
          positions[next * 3 + 2] * frac;

        this.vertexT[s] = t;
        // Start dim
        this.edgeColors[s * 3] = 0.15;
        this.edgeColors[s * 3 + 1] = 0.1;
        this.edgeColors[s * 3 + 2] = 0.03;
      }

      this.edgeGeometry = new THREE.BufferGeometry();
      this.edgeGeometry.setAttribute(
        "position",
        new THREE.BufferAttribute(linePositions, 3),
      );
      this.edgeGeometry.setAttribute(
        "color",
        new THREE.BufferAttribute(this.edgeColors, 3),
      );

      this.edgeMaterial = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.8,
      });

      this.edgeLine = new THREE.Line(this.edgeGeometry, this.edgeMaterial);
      this.edgeLine.renderOrder = 9;
      this.scene.add(this.edgeLine);
    }

    // Pulse glow — soft sprite
    this.pulseTexture = createSoftParticleTexture(128);
    this.pulseGeometry = new THREE.BufferGeometry();
    this.pulseGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3),
    );

    this.pulseMaterial = new THREE.PointsMaterial({
      color: new THREE.Color(COLORS.gold),
      size: 2.0,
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

  animate(deltaSeconds: number): void {
    if (!this.chainPositions || this.chainNodeCount < 2) return;

    const traversalTime = 12;
    this.pulseProgress =
      (this.pulseProgress + deltaSeconds / traversalTime) % 1;

    const count = this.chainNodeCount;
    const t = this.pulseProgress * (count - 1);
    const idx = Math.floor(t);
    const frac = t - idx;
    const next = Math.min(idx + 1, count - 1);

    const x =
      this.chainPositions[idx * 3] * (1 - frac) +
      this.chainPositions[next * 3] * frac;
    const y =
      this.chainPositions[idx * 3 + 1] * (1 - frac) +
      this.chainPositions[next * 3 + 1] * frac;
    const z =
      this.chainPositions[idx * 3 + 2] * (1 - frac) +
      this.chainPositions[next * 3 + 2] * frac;

    if (this.pulsePoints) this.pulsePoints.position.set(x, y, z);

    // Illuminate the chain line near the pulse
    if (this.edgeColors && this.vertexT && this.edgeGeometry) {
      const { r: gR, g: gG, b: gB } = CHAIN_GOLD_RGB;
      const { r: dR, g: dG, b: dB } = CHAIN_DIM_RGB;
      const rangeR = gR - dR, rangeG = gG - dG, rangeB = gB - dB;
      const invFalloff = 1 / 0.12; // reciprocal avoids per-vertex division
      const pp = this.pulseProgress;
      const vt = this.vertexT;
      const ec = this.edgeColors;
      const len = vt.length;

      for (let s = 0; s < len; s++) {
        const dist = Math.abs(vt[s] - pp);
        const brightness = Math.max(0, 1 - dist * invFalloff);
        const b2 = brightness * brightness;
        const off = s * 3;

        ec[off] = dR + rangeR * b2;
        ec[off + 1] = dG + rangeG * b2;
        ec[off + 2] = dB + rangeB * b2;
      }

      this.edgeGeometry.attributes.color.needsUpdate = true;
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
    // Texture is cached/shared — don't dispose it here
    this.nodeTexture = null;
    this.edgeGeometry?.dispose();
    this.edgeGeometry = null;
    this.edgeMaterial?.dispose();
    this.edgeMaterial = null;
    this.edgeColors = null;
    this.vertexT = null;
    this.pulseGeometry?.dispose();
    this.pulseGeometry = null;
    this.pulseMaterial?.dispose();
    this.pulseMaterial = null;
    // Texture is cached/shared — don't dispose it here
    this.pulseTexture = null;
    this.chainPositions = null;
    this.chainNodeCount = 0;
  }
}
