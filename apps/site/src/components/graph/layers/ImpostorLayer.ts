import * as THREE from "three";

/**
 * Layer 0: Wireframe impostor mass.
 *
 * Takes coarse octree positions, builds a kNN proximity graph,
 * generates noisy subdivided curves between neighbors.
 * Many overlapping thin transparent lines accumulate into
 * dark fibrous tissue-like mass — mimics the edge fan structures
 * visible in the full graph without rendering actual edges.
 *
 * ONE draw call via THREE.LineSegments.
 */

const IMPOSTOR_ALPHA = 0.16;
const K_NEIGHBORS = 14;
const SUBDIVISIONS = 10;
const FAN_COUNT = 14;

// Base color as linear RGB — dark charcoal-blue with variation per-line
// Some lines nearly invisible (dark), some clearly visible (lighter) = internal texture
const BASE_R = 0x0c / 255;
const BASE_G = 0x14 / 255;
const BASE_B = 0x1c / 255;
const COLOR_VARIATION = 0.7; // ±70% — wide range: near-black to visible blue-gray
const NOISE_AMP = 0.25; // fraction of edge length
const MIN_POSITIONS = 200; // skip sparse root (98 pts), allow L1+ (397+ pts)
const FADE_IN_SPEED = 1.8; // opacity units per second (~600ms to full)

export class ImpostorLayer {
  private mesh: THREE.LineSegments | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.LineBasicMaterial | null = null;
  private baseOpacity = IMPOSTOR_ALPHA;
  private lastHash = 0;
  private fadeProgress = 0; // 0→1 during fade-in

  constructor(private scene: THREE.Scene) {}

  updateFromPositions(positions: { x: number; y: number; z: number }[]): void {
    // Skip sparse initial loads — avoid dim wireframe before dense data arrives
    if (positions.length < MIN_POSITIONS) return;

    // Simple hash to avoid needless rebuilds
    const hash = positions.length * 1000 + Math.round(
      (positions[0]?.x ?? 0) * 100 + (positions[0]?.y ?? 0) * 10,
    );
    if (hash === this.lastHash && this.mesh) return;
    this.lastHash = hash;
    this.rebuild(positions);
  }

  private rebuild(positions: { x: number; y: number; z: number }[]): void {
    if (positions.length < 10) {
      // Too few — just clean up
      if (this.mesh) {
        this.scene.remove(this.mesh);
        this.mesh = null;
      }
      this.geometry?.dispose();
      this.material?.dispose();
      this.geometry = null;
      this.material = null;
      return;
    }

    // Build new geometry BEFORE disposing old (atomic swap — no blank frame)
    const knnEdges = buildKNN(positions, K_NEIGHBORS);
    const { positions: verts, colors } = buildNoisyCurves(positions, knnEdges);

    const newGeometry = new THREE.BufferGeometry();
    newGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(verts, 3),
    );
    newGeometry.setAttribute(
      "color",
      new THREE.BufferAttribute(colors, 3),
    );

    const newMaterial = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: IMPOSTOR_ALPHA,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });

    const newMesh = new THREE.LineSegments(newGeometry, newMaterial);
    newMesh.renderOrder = 0;

    // Start invisible — animate() will fade in
    const isFirstMesh = !this.mesh;
    if (isFirstMesh) {
      newMaterial.opacity = 0;
      this.fadeProgress = 0;
    }

    // Swap: add new, then remove old
    this.scene.add(newMesh);

    if (this.mesh) this.scene.remove(this.mesh);
    this.geometry?.dispose();
    this.material?.dispose();

    this.geometry = newGeometry;
    this.material = newMaterial;
    this.mesh = newMesh;
  }

  /** Call each frame to drive fade-in animation. */
  animate(delta: number): void {
    if (this.fadeProgress >= 1 || !this.material) return;
    this.fadeProgress = Math.min(1, this.fadeProgress + delta * FADE_IN_SPEED);
    this.material.opacity = this.fadeProgress * this.baseOpacity;
  }

  setVisibility(opacity: number): void {
    if (this.material) {
      this.material.opacity = opacity * this.baseOpacity;
    }
  }

  dispose(): void {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh = null;
    }
    this.geometry?.dispose();
    this.geometry = null;
    this.material?.dispose();
    this.material = null;
    this.lastHash = 0;
  }
}

// ── kNN graph ──────────────────────────────────────────────

type Vec3 = { x: number; y: number; z: number };

/**
 * Build kNN proximity graph with adaptive distance cutoff.
 * Returns deduplicated [i,j] pairs. Only connects points within
 * a distance threshold to prevent long inter-cluster bridges.
 */
function buildKNN(pts: Vec3[], k: number): [number, number][] {
  const n = pts.length;
  const seen = new Set<number>();
  const edges: [number, number][] = [];

  // Pre-allocate distance array
  const dists = new Float64Array(n);

  // Compute median kNN distance for adaptive threshold
  const sampleDistances: number[] = [];
  const sampleCount = Math.min(100, n);
  const step = Math.max(1, Math.floor(n / sampleCount));
  for (let i = 0; i < n; i += step) {
    const px = pts[i].x, py = pts[i].y, pz = pts[i].z;
    for (let j = 0; j < n; j++) {
      const dx = pts[j].x - px, dy = pts[j].y - py, dz = pts[j].z - pz;
      dists[j] = dx * dx + dy * dy + dz * dz;
    }
    dists[i] = Infinity;
    const nearest = partialArgMin(dists, k);
    if (nearest.length > 0) sampleDistances.push(dists[nearest[nearest.length - 1]]);
  }
  sampleDistances.sort((a, b) => a - b);
  // Max distance = 3x the 75th percentile kNN distance (generous but clips outliers)
  const p75 = sampleDistances[Math.floor(sampleDistances.length * 0.75)] ?? Infinity;
  const maxDist2 = p75 * 9; // 3x distance = 9x squared

  for (let i = 0; i < n; i++) {
    const px = pts[i].x, py = pts[i].y, pz = pts[i].z;

    for (let j = 0; j < n; j++) {
      const dx = pts[j].x - px;
      const dy = pts[j].y - py;
      const dz = pts[j].z - pz;
      dists[j] = dx * dx + dy * dy + dz * dz;
    }
    dists[i] = Infinity;

    const nearest = partialArgMin(dists, k);

    for (const j of nearest) {
      if (dists[j] > maxDist2) continue; // skip long bridges
      const key = i < j ? i * n + j : j * n + i;
      if (!seen.has(key)) {
        seen.add(key);
        edges.push([i, j]);
      }
    }
  }

  return edges;
}

/** Return indices of the k smallest values in arr. */
function partialArgMin(arr: Float64Array, k: number): number[] {
  // Simple: keep sorted list of k best
  const best: { idx: number; val: number }[] = [];
  const n = arr.length;
  const kk = Math.min(k, n - 1);

  for (let i = 0; i < n; i++) {
    const v = arr[i];
    if (best.length < kk) {
      best.push({ idx: i, val: v });
      if (best.length === kk) best.sort((a, b) => a.val - b.val);
    } else if (v < best[kk - 1].val) {
      best[kk - 1] = { idx: i, val: v };
      // Re-sort (insertion would be faster but this is fine for k=8)
      best.sort((a, b) => a.val - b.val);
    }
  }

  return best.map((b) => b.idx);
}

// ── Noisy curve generation ─────────────────────────────────

/**
 * For each kNN edge, generate FAN_COUNT noisy curves with
 * SUBDIVISIONS segments each. Returns LineSegments vertex + color buffers.
 * Each fan line gets a random brightness shift for internal texture.
 */
function buildNoisyCurves(
  pts: Vec3[],
  edges: [number, number][],
): { positions: Float32Array; colors: Float32Array } {
  // Each edge → FAN_COUNT curves → SUBDIVISIONS segments → 2 verts → 3 floats
  const maxVerts = edges.length * FAN_COUNT * SUBDIVISIONS * 2 * 3;
  const posBuf = new Float32Array(maxVerts);
  const colBuf = new Float32Array(maxVerts);
  let off = 0;

  for (const [ai, bi] of edges) {
    const a = pts[ai], b = pts[bi];
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len < 0.001) continue;

    // Perpendicular frame for noise displacement
    const inv = 1 / len;
    const frame = perpFrame(dx * inv, dy * inv, dz * inv);
    const amp = len * NOISE_AMP;

    for (let f = 0; f < FAN_COUNT; f++) {
      const seed = ai * 997 + bi * 7 + f * 31;

      // Per-fan brightness variation — creates internal texture
      const brightnessShift = 1.0 + noise(seed + 5000) * COLOR_VARIATION;
      const r = Math.min(1, BASE_R * brightnessShift);
      const g = Math.min(1, BASE_G * brightnessShift);
      const b_ = Math.min(1, BASE_B * brightnessShift);

      let prevX = a.x, prevY = a.y, prevZ = a.z;

      for (let s = 1; s <= SUBDIVISIONS; s++) {
        const t = s / SUBDIVISIONS;
        let x = a.x + dx * t;
        let y = a.y + dy * t;
        let z = a.z + dz * t;

        // Perpendicular noise displacement, sinusoidal envelope
        if (s < SUBDIVISIONS) {
          const envelope = Math.sin(t * Math.PI);
          const n1 = noise(seed + s * 17) * amp * envelope;
          const n2 = noise(seed + s * 31 + 100) * amp * envelope;
          x += frame.px * n1 + frame.qx * n2;
          y += frame.py * n1 + frame.qy * n2;
          z += frame.pz * n1 + frame.qz * n2;
        }

        // LineSegments pair: prev → current (position)
        posBuf[off] = prevX; posBuf[off + 1] = prevY; posBuf[off + 2] = prevZ;
        posBuf[off + 3] = x;  posBuf[off + 4] = y;    posBuf[off + 5] = z;
        // Same pair (color)
        colBuf[off] = r; colBuf[off + 1] = g; colBuf[off + 2] = b_;
        colBuf[off + 3] = r; colBuf[off + 4] = g; colBuf[off + 5] = b_;
        off += 6;

        prevX = x; prevY = y; prevZ = z;
      }
    }
  }

  return {
    positions: posBuf.slice(0, off),
    colors: colBuf.slice(0, off),
  };
}

/** Two perpendicular unit vectors to direction (dx,dy,dz). */
function perpFrame(dx: number, dy: number, dz: number) {
  let ux = 0, uy = 1, uz = 0;
  if (Math.abs(dy) > 0.9) { ux = 1; uy = 0; }

  const px = dy * uz - dz * uy;
  const py = dz * ux - dx * uz;
  const pz = dx * uy - dy * ux;
  const pl = Math.sqrt(px * px + py * py + pz * pz);

  const qx = dy * (pz / pl) - dz * (py / pl);
  const qy = dz * (px / pl) - dx * (pz / pl);
  const qz = dx * (py / pl) - dy * (px / pl);
  const ql = Math.sqrt(qx * qx + qy * qy + qz * qz);

  return {
    px: px / pl, py: py / pl, pz: pz / pl,
    qx: qx / ql, qy: qy / ql, qz: qz / ql,
  };
}

/** Deterministic noise in [-1, 1]. */
function noise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}
