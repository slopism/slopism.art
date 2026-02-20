import * as THREE from "three";
import type { OctreeCellPosition } from "../types";
import { buildGridKnn, type KnnResult } from "../utils/gridKnn";

/**
 * Layer 0: Filled fibrous mass.
 *
 * Two sub-meshes built ONCE from ~9000 octree positions:
 *
 * 1. **Fill mesh** — triangle mesh from kNN mutual triplets.
 *    For every three points that are mutually kNN-connected, emit a triangle.
 *    Fragment shader applies procedural 3D FBM noise for organic texture.
 *    NormalBlending → solid dark fill. renderOrder -1 (behind everything).
 *
 * 2. **Line mesh** — instanced billboard quads between kNN pairs.
 *    AdditiveBlending → directional fan structures accumulate at boundary.
 *    renderOrder 1 (on top of fill).
 *
 * Two draw calls total. Static after build. ~200k fill triangles + ~45k line quads.
 */

const K_NEIGHBORS = 25;
const LINE_WIDTH = 0.005;
const LINE_OPACITY = 0.4;
const FILL_OPACITY = 0.1;
const NOISE_SCALE = 0.5;
const FADE_IN_SPEED = 1.8;

// ── Line shaders ────────────────────────────────────────────

const lineVertexShader = /* glsl */ `
  attribute vec3 aPosA;
  attribute vec3 aPosB;
  attribute float aBrightness;

  varying float vEdgeDist;
  varying float vAlongDist;
  varying float vBrightness;

  uniform float uLineWidth;

  void main() {
    float along = position.x;
    float across = position.y;

    vec3 worldPos = mix(aPosA, aPosB, along);

    vec4 mvA = modelViewMatrix * vec4(aPosA, 1.0);
    vec4 mvB = modelViewMatrix * vec4(aPosB, 1.0);
    vec4 clipA = projectionMatrix * mvA;
    vec4 clipB = projectionMatrix * mvB;
    vec2 screenA = clipA.xy / clipA.w;
    vec2 screenB = clipB.xy / clipB.w;

    vec2 lineDir = screenB - screenA;
    float lineLen = length(lineDir);
    vec2 normal = lineLen > 0.0001
      ? vec2(-lineDir.y, lineDir.x) / lineLen
      : vec2(0.0, 1.0);

    vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
    vec4 clipPos = projectionMatrix * mvPos;
    clipPos.xy += normal * across * uLineWidth * clipPos.w;

    vec2 extend = lineDir * 0.02 * (along * 2.0 - 1.0);
    clipPos.xy += extend * clipPos.w;

    gl_Position = clipPos;
    vEdgeDist = across;
    vAlongDist = along;
    vBrightness = aBrightness;
  }
`;

const lineFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;

  varying float vEdgeDist;
  varying float vAlongDist;
  varying float vBrightness;

  void main() {
    float edge = 1.0 - abs(vEdgeDist);
    edge = edge * edge;

    float taper = smoothstep(0.0, 0.08, vAlongDist)
                * smoothstep(1.0, 0.92, vAlongDist);

    float alpha = edge * taper * vBrightness * uOpacity;
    if (alpha < 0.001) discard;

    gl_FragColor = vec4(uColor * alpha, alpha);
  }
`;

// ── Fill mesh shaders (procedural 3D noise) ─────────────────

const fillVertexShader = /* glsl */ `
  varying vec3 vWorldPos;

  void main() {
    vWorldPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fillFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uNoiseScale;

  varying vec3 vWorldPos;

  // Simple hash for value noise
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  // 3D value noise with smooth interpolation
  float noise3D(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  // Fractal Brownian Motion — 4 octaves
  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3D(p);
      p *= 2.0;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float n = fbm(vWorldPos * uNoiseScale);

    // Use noise to modulate both brightness and alpha
    float brightness = 0.4 + n * 0.6;
    float alpha = n * n * uOpacity; // squared for more contrast

    if (alpha < 0.002) discard;

    gl_FragColor = vec4(uColor * brightness, alpha);
  }
`;

// ── Layer class ────────────────────────────────────────────

export class FanMassLayer {
  // Billboard lines (fan structure)
  private lineMesh: THREE.Mesh | null = null;
  private lineGeometry: THREE.InstancedBufferGeometry | null = null;
  private lineMaterial: THREE.ShaderMaterial | null = null;
  // Triangle fill mesh (solid body)
  private fillMesh: THREE.Mesh | null = null;
  private fillGeometry: THREE.BufferGeometry | null = null;
  private fillMaterial: THREE.ShaderMaterial | null = null;

  private built = false;
  private fadeProgress = 0;
  private knnResult: { degrees: Uint16Array } | null = null;

  constructor(private scene: THREE.Scene) {}

  /** Build both line and fill geometry once. Subsequent calls are no-ops. */
  buildFromPositions(positions: OctreeCellPosition[]): void {
    if (this.built) { console.log("[FanMass] buildFromPositions: already built, skipping"); return; }
    if (positions.length < 1000) { console.log(`[FanMass] buildFromPositions: too few positions (${positions.length}), need 1000+`); return; }
    console.log(`[FanMass] buildFromPositions: building with ${positions.length} positions`);
    this.built = true;

    const count = positions.length;
    const posFlat = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      posFlat[i * 3] = positions[i].x;
      posFlat[i * 3 + 1] = positions[i].y;
      posFlat[i * 3 + 2] = positions[i].z;
    }

    console.log(`[FanMass] running kNN (K=${K_NEIGHBORS})...`);
    const knn = buildGridKnn(posFlat, count, K_NEIGHBORS);
    this.knnResult = knn;
    console.log(`[FanMass] kNN done: ${knn.pairCount} pairs`);

    this.buildLineMesh(posFlat, count, knn);
    this.buildFillMesh(posFlat, count, knn);
  }

  /** Instanced billboard quads between kNN pairs — fan structure at boundaries. */
  private buildLineMesh(
    posFlat: Float32Array,
    count: number,
    knn: KnnResult,
  ): void {
    let maxDeg = 1;
    for (let i = 0; i < count; i++) {
      if (knn.degrees[i] > maxDeg) maxDeg = knn.degrees[i];
    }

    const numPairs = knn.pairCount;
    const posABuf = new Float32Array(numPairs * 3);
    const posBBuf = new Float32Array(numPairs * 3);
    const brightBuf = new Float32Array(numPairs);

    for (let p = 0; p < numPairs; p++) {
      const i = knn.pairs[p * 2];
      const j = knn.pairs[p * 2 + 1];

      posABuf[p * 3] = posFlat[i * 3];
      posABuf[p * 3 + 1] = posFlat[i * 3 + 1];
      posABuf[p * 3 + 2] = posFlat[i * 3 + 2];

      posBBuf[p * 3] = posFlat[j * 3];
      posBBuf[p * 3 + 1] = posFlat[j * 3 + 1];
      posBBuf[p * 3 + 2] = posFlat[j * 3 + 2];

      const avgDeg = (knn.degrees[i] + knn.degrees[j]) / 2;
      const degRatio = avgDeg / maxDeg;
      brightBuf[p] = 0.2 + 1.3 * (1 - degRatio);
    }

    const templatePos = new Float32Array([
      0, -1, 0,
      1, -1, 0,
      1,  1, 0,
      0,  1, 0,
    ]);
    const templateIndex = new Uint16Array([0, 1, 2, 0, 2, 3]);

    this.lineGeometry = new THREE.InstancedBufferGeometry();
    this.lineGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(templatePos, 3),
    );
    this.lineGeometry.setIndex(new THREE.BufferAttribute(templateIndex, 1));
    this.lineGeometry.setAttribute(
      "aPosA",
      new THREE.InstancedBufferAttribute(posABuf, 3),
    );
    this.lineGeometry.setAttribute(
      "aPosB",
      new THREE.InstancedBufferAttribute(posBBuf, 3),
    );
    this.lineGeometry.setAttribute(
      "aBrightness",
      new THREE.InstancedBufferAttribute(brightBuf, 1),
    );

    this.lineMaterial = new THREE.ShaderMaterial({
      vertexShader: lineVertexShader,
      fragmentShader: lineFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0.15, 0.20, 0.25) },
        uOpacity: { value: 0 },
        uLineWidth: { value: LINE_WIDTH },
      },
    });

    this.lineMesh = new THREE.Mesh(this.lineGeometry, this.lineMaterial);
    this.lineMesh.renderOrder = 1;
    this.lineMesh.frustumCulled = false;
    this.scene.add(this.lineMesh);
  }

  /** Triangle mesh from kNN mutual triplets — solid filled body with noise texture. */
  private buildFillMesh(
    posFlat: Float32Array,
    count: number,
    knn: KnnResult,
  ): void {
    // Build adjacency: for each point, a Set of its neighbors
    const adj: Set<number>[] = Array.from({ length: count }, () => new Set());
    for (let p = 0; p < knn.pairCount; p++) {
      const i = knn.pairs[p * 2];
      const j = knn.pairs[p * 2 + 1];
      adj[i].add(j);
      adj[j].add(i);
    }

    // Find all triangles where all 3 edges exist (deduplicated: i < j < k)
    const triIndices: number[] = [];
    for (let p = 0; p < knn.pairCount; p++) {
      const i = knn.pairs[p * 2];
      const j = knn.pairs[p * 2 + 1]; // i < j guaranteed
      // Look for common neighbors k > j
      for (const k of adj[j]) {
        if (k > j && adj[i].has(k)) {
          triIndices.push(i, j, k);
        }
      }
    }

    if (triIndices.length === 0) return;

    this.fillGeometry = new THREE.BufferGeometry();
    this.fillGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(posFlat, 3),
    );
    this.fillGeometry.setIndex(
      count > 65535
        ? new THREE.BufferAttribute(new Uint32Array(triIndices), 1)
        : new THREE.BufferAttribute(new Uint16Array(triIndices), 1),
    );

    this.fillMaterial = new THREE.ShaderMaterial({
      vertexShader: fillVertexShader,
      fragmentShader: fillFragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      uniforms: {
        uColor: { value: new THREE.Color(0.06, 0.12, 0.15) },
        uOpacity: { value: 0 },
        uNoiseScale: { value: NOISE_SCALE },
      },
    });

    this.fillMesh = new THREE.Mesh(this.fillGeometry, this.fillMaterial);
    this.fillMesh.renderOrder = -1; // behind everything
    this.fillMesh.frustumCulled = false;
    this.scene.add(this.fillMesh);
  }

  /** Get kNN degrees for boundary detection. */
  getKnnResult(): { degrees: Uint16Array } | null {
    return this.knnResult;
  }

  /** Per-frame fade-in. Only ticks after mesh is built. */
  animate(delta: number): void {
    if (!this.built || this.fadeProgress >= 1) return;
    this.fadeProgress = Math.min(1, this.fadeProgress + delta * FADE_IN_SPEED);

    if (this.lineMaterial) {
      this.lineMaterial.uniforms.uOpacity.value =
        this.fadeProgress * LINE_OPACITY;
    }
    if (this.fillMaterial) {
      // Cubic ease-in: many overlapping triangles accumulate fast with NormalBlending,
      // so the fill needs to start nearly invisible and ramp up late.
      const t = this.fadeProgress;
      this.fillMaterial.uniforms.uOpacity.value = t * FILL_OPACITY;
    }
  }

  setVisibility(opacity: number): void {
    if (this.lineMaterial) {
      this.lineMaterial.uniforms.uOpacity.value = opacity * LINE_OPACITY;
    }
    if (this.fillMaterial) {
      this.fillMaterial.uniforms.uOpacity.value = opacity * FILL_OPACITY;
    }
  }

  updateResolution(_w: number, _h: number): void {
    // Line width is in NDC — resolution-independent
  }

  dispose(): void {
    if (this.lineMesh) {
      this.scene.remove(this.lineMesh);
      this.lineMesh = null;
    }
    if (this.fillMesh) {
      this.scene.remove(this.fillMesh);
      this.fillMesh = null;
    }
    this.lineGeometry?.dispose();
    this.lineGeometry = null;
    this.lineMaterial?.dispose();
    this.lineMaterial = null;
    this.fillGeometry?.dispose();
    this.fillGeometry = null;
    this.fillMaterial?.dispose();
    this.fillMaterial = null;
    this.knnResult = null;
    this.built = false;
  }
}
