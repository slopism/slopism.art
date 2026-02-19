import * as THREE from "three";
import type { GraphNode, GraphEdge } from "../types";
import { COLORS } from "../utils/colors";

/**
 * Layer 2: Edge filaments (the connective tissue).
 *
 * Renders graph edges as semi-transparent line segments with per-vertex
 * color. Hub endpoints are brighter, leaf endpoints are dimmer —
 * creates the fan-like gradient seen in reference images.
 *
 * Pre-allocates buffers once. Updates write in-place + adjust draw range.
 * ONE draw call via THREE.LineSegments.
 */

const MAX_EDGES = 100_000;
const EDGE_OPACITY = 0.25;
const BASE_R = ((COLORS.edgeTeal >> 16) & 0xff) / 255;
const BASE_G = ((COLORS.edgeTeal >> 8) & 0xff) / 255;
const BASE_B = (COLORS.edgeTeal & 0xff) / 255;

export class EdgeLayer {
  private lines: THREE.LineSegments | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.LineBasicMaterial | null = null;
  private positionAttr: THREE.BufferAttribute | null = null;
  private colorAttr: THREE.BufferAttribute | null = null;

  constructor(private scene: THREE.Scene) {}

  update(edges: GraphEdge[], nodeMap: Map<string, GraphNode>): void {
    if (edges.length === 0) {
      if (this.geometry) this.geometry.setDrawRange(0, 0);
      return;
    }

    if (!this.geometry) this.initGeometry();

    const posBuf = this.positionAttr!.array as Float32Array;
    const colBuf = this.colorAttr!.array as Float32Array;

    // Count degree per node for brightness scaling
    const degree = new Map<string, number>();
    for (const edge of edges) {
      degree.set(edge.sourceId, (degree.get(edge.sourceId) ?? 0) + 1);
      degree.set(edge.targetId, (degree.get(edge.targetId) ?? 0) + 1);
    }

    let maxDeg = 1;
    for (const d of degree.values()) {
      if (d > maxDeg) maxDeg = d;
    }

    // Each edge = 2 vertices (start + end)
    let idx = 0;
    const maxIdx = Math.min(edges.length, MAX_EDGES);

    for (let e = 0; e < maxIdx; e++) {
      const edge = edges[e];
      const src = nodeMap.get(edge.sourceId);
      const tgt = nodeMap.get(edge.targetId);
      if (!src || !tgt) continue;

      posBuf[idx * 6] = src.x;
      posBuf[idx * 6 + 1] = src.y;
      posBuf[idx * 6 + 2] = src.z;
      posBuf[idx * 6 + 3] = tgt.x;
      posBuf[idx * 6 + 4] = tgt.y;
      posBuf[idx * 6 + 5] = tgt.z;

      const srcBright = 0.7 + 0.3 * Math.sqrt((degree.get(edge.sourceId) ?? 1) / maxDeg);
      const tgtBright = 0.7 + 0.3 * Math.sqrt((degree.get(edge.targetId) ?? 1) / maxDeg);

      colBuf[idx * 6] = BASE_R * srcBright;
      colBuf[idx * 6 + 1] = BASE_G * srcBright;
      colBuf[idx * 6 + 2] = BASE_B * srcBright;
      colBuf[idx * 6 + 3] = BASE_R * tgtBright;
      colBuf[idx * 6 + 4] = BASE_G * tgtBright;
      colBuf[idx * 6 + 5] = BASE_B * tgtBright;

      idx++;
    }

    this.positionAttr!.needsUpdate = true;
    this.colorAttr!.needsUpdate = true;
    // LineSegments: draw range is in vertices, each edge = 2 vertices
    this.geometry!.setDrawRange(0, idx * 2);
    this.geometry!.computeBoundingSphere();
  }

  private initGeometry(): void {
    const posBuf = new Float32Array(MAX_EDGES * 6);
    this.positionAttr = new THREE.BufferAttribute(posBuf, 3);
    this.positionAttr.setUsage(THREE.DynamicDrawUsage);

    const colBuf = new Float32Array(MAX_EDGES * 6);
    this.colorAttr = new THREE.BufferAttribute(colBuf, 3);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", this.positionAttr);
    this.geometry.setAttribute("color", this.colorAttr);
    this.geometry.setDrawRange(0, 0);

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
    this.positionAttr = null;
    this.colorAttr = null;
    this.material?.dispose();
    this.material = null;
  }
}
