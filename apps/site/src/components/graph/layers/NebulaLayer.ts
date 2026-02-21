import * as THREE from "three";
import type { OctreeCellPosition } from "../types";

/**
 * Layer A: The Nebula (static-ish).
 *
 * Coarse point cloud from octree positions. Each point is a soft additive
 * circle — dense areas accumulate brightness from overlapping sprites.
 * Rebuilds when new data arrives (octree progressive loading).
 *
 * Octree positions are sparse (~1400), so we jitter each into several
 * variants to create visual density.
 *
 * Uses premultiplied-alpha output with ONE+ONE blending so the alpha
 * channel builds to opaque where content exists (transparent canvas).
 */

const FADE_IN_SPEED = 1.5;
const DEFAULT_GLOBAL_OPACITY = 0.08;
/** How many jittered variants per octree position. */
const JITTER_COUNT = 5;

const vertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aBrightness;
  uniform float uPointScale;
  varying float vBrightness;
  varying float vDist;
  varying vec3 vWorldPos;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vDist = length(mvPos.xyz);
    vBrightness = aBrightness;
    vWorldPos = position;
    gl_PointSize = aSize * (uPointScale / vDist);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uFogMax;
  uniform float uGlobalOpacity;
  varying float vBrightness;
  varying float vDist;
  varying vec3 vWorldPos;

  // Simple hash for procedural noise
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;

    float alpha = smoothstep(1.0, 0.0, d);

    // Break up the smooth blob with world-position-seeded noise
    vec2 noiseCoord = vWorldPos.xy * 0.1 + gl_PointCoord * 3.0;
    float noise = hash(noiseCoord);
    alpha *= 0.5 + noise * 0.5;

    float fog = 1.0 - smoothstep(0.0, uFogMax, vDist);
    alpha *= vBrightness * fog * uGlobalOpacity;

    // Depth-based color shift: closer = brighter teal, farther = darker blue-teal
    float depthMix = smoothstep(0.0, uFogMax * 0.5, vDist);
    vec3 nearColor = uColor * 1.2;
    vec3 farColor = uColor * vec3(0.6, 0.8, 1.0);
    vec3 finalColor = mix(nearColor, farColor, depthMix);

    // Premultiplied alpha output — rgb already scaled by alpha
    gl_FragColor = vec4(finalColor * alpha, alpha);
  }
`;

/** Simple deterministic RNG for jitter. */
function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class NebulaLayer {
  private points: THREE.Points | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.ShaderMaterial | null = null;
  private fadeProgress = 0;
  private lastCount = 0;

  constructor(private scene: THREE.Scene) {}

  /** Build from octree cell positions. Rebuilds if more data arrives. */
  buildFromPositions(positions: OctreeCellPosition[]): void {
    if (positions.length === this.lastCount) return;
    this.lastCount = positions.length;

    const srcCount = positions.length;

    // Compute extent from source positions
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < srcCount; i++) {
      const { x, y, z } = positions[i];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const extent = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);
    const avgSpacing = extent / Math.cbrt(srcCount);
    const jitterRadius = avgSpacing * 0.6;

    // Generate jittered variants
    const count = srcCount * JITTER_COUNT;
    const posBuf = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const brightnesses = new Float32Array(count);

    const rng = mulberry32(42);
    const baseSize = avgSpacing * 0.25;

    let idx = 0;
    for (let i = 0; i < srcCount; i++) {
      const { x, y, z } = positions[i];
      for (let j = 0; j < JITTER_COUNT; j++) {
        const jx = (rng() - 0.5) * jitterRadius * 2;
        const jy = (rng() - 0.5) * jitterRadius * 2;
        const jz = (rng() - 0.5) * jitterRadius * 2;
        posBuf[idx * 3] = x + jx;
        posBuf[idx * 3 + 1] = y + jy;
        posBuf[idx * 3 + 2] = z + jz;
        // Vary sizes for organic feel
        sizes[idx] = baseSize * (0.5 + rng() * 1.0);
        brightnesses[idx] = 0.08 + rng() * 0.12;
        idx++;
      }
    }

    this.build(posBuf, sizes, brightnesses, count, extent);
  }

  private build(
    positions: Float32Array,
    sizes: Float32Array,
    brightnesses: Float32Array,
    count: number,
    extent: number,
  ): void {
    this.disposeGeometry();

    const pointScale = extent * 3;
    const fogMax = extent * 8;

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    this.geometry.setAttribute("aBrightness", new THREE.BufferAttribute(brightnesses, 1));
    this.geometry.setDrawRange(0, count);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: {
        uColor: { value: new THREE.Color(0x3a8a8a) },
        uFogMax: { value: fogMax },
        uGlobalOpacity: { value: this.fadeProgress * DEFAULT_GLOBAL_OPACITY },
        uPointScale: { value: pointScale },
      },
      vertexShader,
      fragmentShader,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.renderOrder = 0;
    this.points.frustumCulled = false;
    this.scene.add(this.points);
  }

  animate(delta: number): void {
    if (!this.material || this.fadeProgress >= 1) return;
    this.fadeProgress = Math.min(1, this.fadeProgress + delta * FADE_IN_SPEED);
    this.material.uniforms.uGlobalOpacity.value =
      this.fadeProgress * DEFAULT_GLOBAL_OPACITY;
  }

  private disposeGeometry(): void {
    if (this.points) {
      this.scene.remove(this.points);
      this.points = null;
    }
    this.geometry?.dispose();
    this.geometry = null;
    this.material?.dispose();
    this.material = null;
  }

  dispose(): void {
    this.disposeGeometry();
    this.fadeProgress = 0;
    this.lastCount = 0;
  }
}
