import * as THREE from "three";
import type { GraphNode } from "../types";
import { COLORS } from "../utils/colors";

/**
 * Layer 4: The golden chain (the signal).
 *
 * SEPARATE system on top of everything. The only bright element.
 * Gold nodes (bright, full opacity) + gold edges (spline connecting them)
 * + traveling pulse.
 *
 * Bloom threshold is set so only this layer blooms.
 */
export class ChainLayer {
  private nodePoints: THREE.Points | null = null;
  private nodeGeometry: THREE.BufferGeometry | null = null;
  private nodeMaterial: THREE.PointsMaterial | null = null;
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

    // Gold node points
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

    this.nodeMaterial = new THREE.PointsMaterial({
      color: new THREE.Color(COLORS.gold),
      size: 5,
      sizeAttenuation: true,
      transparent: false,
      depthWrite: true,
    });

    this.nodePoints = new THREE.Points(this.nodeGeometry, this.nodeMaterial);
    this.nodePoints.renderOrder = 10;
    this.scene.add(this.nodePoints);

    // Gold edge spline
    if (chainNodes.length >= 2) {
      const curvePoints = chainNodes.map(
        (n) => new THREE.Vector3(n.x, n.y, n.z),
      );
      const curve = new THREE.CatmullRomCurve3(curvePoints, false, "catmullrom", 0.5);
      const linePoints = curve.getPoints(chainNodes.length * 10);

      this.edgeGeometry = new THREE.BufferGeometry().setFromPoints(linePoints);
      this.edgeMaterial = new THREE.LineBasicMaterial({
        color: new THREE.Color(COLORS.gold),
        linewidth: 2,
        transparent: true,
        opacity: 0.9,
      });

      this.edgeLine = new THREE.Line(this.edgeGeometry, this.edgeMaterial);
      this.edgeLine.renderOrder = 9;
      this.scene.add(this.edgeLine);
    }

    // Traveling pulse sphere
    this.pulseMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color(COLORS.gold),
      transparent: true,
      opacity: 1.0,
    });
    const pulseGeo = new THREE.SphereGeometry(0.8, 12, 12);
    this.pulse = new THREE.Mesh(pulseGeo, this.pulseMaterial);
    this.pulse.renderOrder = 11;
    this.scene.add(this.pulse);
    this.pulseProgress = 0;
  }

  /** Advance the traveling pulse along the chain. Called each frame. */
  animate(deltaSeconds: number): void {
    if (!this.pulse || !this.chainPositions || this.chainPositions.length < 6)
      return;

    const traversalTime = 4; // seconds for full traversal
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

    // Pulsing glow
    if (this.pulseMaterial) {
      this.pulseMaterial.opacity = 0.6 + Math.sin(this.pulseProgress * Math.PI * 2) * 0.4;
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
    this.edgeGeometry?.dispose();
    this.edgeGeometry = null;
    this.edgeMaterial?.dispose();
    this.edgeMaterial = null;
    this.pulseMaterial?.dispose();
    this.pulseMaterial = null;
    this.chainPositions = null;
  }
}
