import * as THREE from "three";
import type { GraphNode, GraphEdge } from "../types";
import { COLORS } from "../utils/colors";

/**
 * Layer 2: Edge filaments (the connective tissue).
 *
 * Renders graph edges as semi-transparent line segments.
 * Creates the fan-like structures radiating from hub nodes
 * that give the cloud its internal fibrous texture.
 * ONE draw call via THREE.LineSegments.
 */

const EDGE_OPACITY = 0.5;

export class EdgeLayer {
  private lines: THREE.LineSegments | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.LineBasicMaterial | null = null;

  constructor(private scene: THREE.Scene) {}

  update(edges: GraphEdge[], nodeMap: Map<string, GraphNode>): void {
    this.dispose();

    if (edges.length === 0) return;

    // Each edge = 2 vertices (start + end), each vertex = 3 floats
    const positions = new Float32Array(edges.length * 6);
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
      idx++;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions.subarray(0, idx * 6), 3),
    );

    this.material = new THREE.LineBasicMaterial({
      color: new THREE.Color(COLORS.edgeTeal),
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
