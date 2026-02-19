import * as THREE from "three";
import type { GraphNode, GraphEdge } from "../types";
import { COLORS } from "../utils/colors";

/**
 * Layer 2: Edge filaments (the connective tissue).
 *
 * Renders graph edges as semi-transparent line segments with per-vertex
 * color. Hub endpoints are brighter, leaf endpoints are dimmer —
 * creates the fan-like gradient seen in reference images.
 * ONE draw call via THREE.LineSegments.
 */

const EDGE_OPACITY = 0.06;
const BASE_R = ((COLORS.edgeTeal >> 16) & 0xff) / 255;
const BASE_G = ((COLORS.edgeTeal >> 8) & 0xff) / 255;
const BASE_B = (COLORS.edgeTeal & 0xff) / 255;

export class EdgeLayer {
  private lines: THREE.LineSegments | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.LineBasicMaterial | null = null;

  constructor(private scene: THREE.Scene) {}

  update(edges: GraphEdge[], nodeMap: Map<string, GraphNode>): void {
    this.dispose();

    if (edges.length === 0) return;

    // Count degree per node for brightness scaling
    const degree = new Map<string, number>();
    for (const edge of edges) {
      degree.set(edge.sourceId, (degree.get(edge.sourceId) ?? 0) + 1);
      degree.set(edge.targetId, (degree.get(edge.targetId) ?? 0) + 1);
    }

    // Find max degree for normalization
    let maxDeg = 1;
    for (const d of degree.values()) {
      if (d > maxDeg) maxDeg = d;
    }

    // Each edge = 2 vertices (start + end)
    const positions = new Float32Array(edges.length * 6);
    const colors = new Float32Array(edges.length * 6);
    let idx = 0;

    for (const edge of edges) {
      const src = nodeMap.get(edge.sourceId);
      const tgt = nodeMap.get(edge.targetId);
      if (!src || !tgt) continue;

      positions[idx * 6] = src.x;
      positions[idx * 6 + 1] = src.y;
      positions[idx * 6 + 2] = src.z;
      positions[idx * 6 + 3] = tgt.x;
      positions[idx * 6 + 4] = tgt.y;
      positions[idx * 6 + 5] = tgt.z;

      // Higher-degree endpoint = slightly brighter (subtle hub glow)
      const srcBright = 0.7 + 0.3 * Math.sqrt((degree.get(edge.sourceId) ?? 1) / maxDeg);
      const tgtBright = 0.7 + 0.3 * Math.sqrt((degree.get(edge.targetId) ?? 1) / maxDeg);

      colors[idx * 6] = BASE_R * srcBright;
      colors[idx * 6 + 1] = BASE_G * srcBright;
      colors[idx * 6 + 2] = BASE_B * srcBright;
      colors[idx * 6 + 3] = BASE_R * tgtBright;
      colors[idx * 6 + 4] = BASE_G * tgtBright;
      colors[idx * 6 + 5] = BASE_B * tgtBright;

      idx++;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions.subarray(0, idx * 6), 3),
    );
    this.geometry.setAttribute(
      "color",
      new THREE.BufferAttribute(colors.subarray(0, idx * 6), 3),
    );
    this.geometry.computeBoundingSphere();

    this.material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: EDGE_OPACITY,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.lines = new THREE.LineSegments(this.geometry, this.material);
    this.lines.renderOrder = 1;
    this.scene.add(this.lines);
  }

  setVisibility(opacity: number): void {
    if (this.material) {
      this.material.opacity = opacity * EDGE_OPACITY;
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
  }
}
