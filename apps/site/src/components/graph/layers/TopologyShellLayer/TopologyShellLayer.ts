import * as THREE from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";

// Debug-only shell: a lightweight convex wrap over sampled graph points.
// This gives a stable "whole topology envelope" without per-frame heavy compute.
const MAX_SAMPLE_POINTS = 420;
const MAX_BRANCH_HULLS = 7;
const MIN_CLUSTER_POINTS = 12;
const KMEANS_ITERATIONS = 6;

type Position3 = { x: number; y: number; z: number };
type HullEntry = {
  mesh: THREE.Mesh;
  geometry: ConvexGeometry;
  material: THREE.MeshBasicMaterial;
};

export class TopologyShellLayer {
  private group = new THREE.Group();
  private hulls: HullEntry[] = [];
  private visible = false;

  constructor(private scene: THREE.Scene) {
    this.group.visible = this.visible;
    this.scene.add(this.group);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.group.visible = visible;
  }

  buildFromPositions(positions: Position3[]): void {
    const sampled = this.samplePositions(positions, MAX_SAMPLE_POINTS);
    if (sampled.length < 4) {
      this.disposeHulls();
      return;
    }

    const clusters = this.clusterByKMeans(sampled);
    this.disposeHulls();

    this.addHull(sampled, 0.08, 7);
    for (let i = 0; i < clusters.length; i++) {
      const cluster = clusters[i];
      if (cluster.length < 4) continue;
      const rankFade = 1 - i / Math.max(1, clusters.length);
      const opacity = 0.14 + rankFade * 0.18;
      this.addHull(cluster, opacity, 8);
    }
    this.group.visible = this.visible;
  }

  private samplePositions(positions: Position3[], maxCount: number): Position3[] {
    if (positions.length <= maxCount) return positions;
    const stride = Math.ceil(positions.length / maxCount);
    const sampled: Position3[] = [];
    for (let i = 0; i < positions.length && sampled.length < maxCount; i += stride) {
      sampled.push(positions[i]);
    }
    return sampled;
  }

  private clusterByKMeans(points: Position3[]): Position3[][] {
    if (points.length < MIN_CLUSTER_POINTS * 2) return [points];
    const clusterCount = THREE.MathUtils.clamp(
      Math.round(points.length / 60),
      2,
      MAX_BRANCH_HULLS,
    );
    const centers = this.initCenters(points, clusterCount);
    const assignments = new Int16Array(points.length);

    for (let iter = 0; iter < KMEANS_ITERATIONS; iter++) {
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        let best = 0;
        let bestD2 = Infinity;
        for (let c = 0; c < centers.length; c++) {
          const center = centers[c];
          const dx = p.x - center.x;
          const dy = p.y - center.y;
          const dz = p.z - center.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = c;
          }
        }
        assignments[i] = best;
      }

      const accum = Array.from({ length: clusterCount }, () => ({
        x: 0,
        y: 0,
        z: 0,
        count: 0,
      }));
      for (let i = 0; i < points.length; i++) {
        const idx = assignments[i];
        accum[idx].x += points[i].x;
        accum[idx].y += points[i].y;
        accum[idx].z += points[i].z;
        accum[idx].count += 1;
      }
      for (let i = 0; i < centers.length; i++) {
        if (accum[i].count === 0) continue;
        centers[i] = {
          x: accum[i].x / accum[i].count,
          y: accum[i].y / accum[i].count,
          z: accum[i].z / accum[i].count,
        };
      }
    }

    const clusters = Array.from({ length: clusterCount }, () => [] as Position3[]);
    for (let i = 0; i < points.length; i++) {
      clusters[assignments[i]].push(points[i]);
    }

    const filtered = clusters
      .filter((cluster) => cluster.length >= MIN_CLUSTER_POINTS)
      .sort((a, b) => b.length - a.length);
    return filtered.length > 0 ? filtered : [points];
  }

  private initCenters(points: Position3[], count: number): Position3[] {
    const sorted = [...points].sort(
      (a, b) => (a.x + a.y + a.z) - (b.x + b.y + b.z),
    );
    const centers: Position3[] = [];
    for (let i = 0; i < count; i++) {
      const idx = Math.min(
        sorted.length - 1,
        Math.floor(((i + 0.5) / count) * sorted.length),
      );
      centers.push(sorted[idx]);
    }
    return centers;
  }

  private addHull(points: Position3[], opacity: number, renderOrder: number): void {
    if (points.length < 4) return;
    try {
      const geometry = new ConvexGeometry(
        points.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
      );
      const material = new THREE.MeshBasicMaterial({
        color: 0x8a8678,
        wireframe: true,
        transparent: true,
        opacity,
        depthWrite: false,
        depthTest: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneFactor,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = renderOrder;
      this.group.add(mesh);
      this.hulls.push({ mesh, geometry, material });
    } catch {
      // Ignore degenerate sets where ConvexGeometry cannot build a hull.
    }
  }

  private disposeHulls(): void {
    for (const hull of this.hulls) {
      this.group.remove(hull.mesh);
      hull.geometry.dispose();
      hull.material.dispose();
    }
    this.hulls = [];
  }

  dispose(): void {
    this.disposeHulls();
    this.scene.remove(this.group);
  }
}
