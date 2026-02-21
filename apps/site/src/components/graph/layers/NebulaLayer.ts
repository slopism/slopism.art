import * as THREE from "three";
import type { OctreeCellPosition } from "../types";

/**
 * Layer A: The Nebula.
 *
 * Two-stage pipeline:
 * 1) render octree positions into a low-res density target
 * 2) blur + composite as a fullscreen static/noise mass
 *
 * Uses premultiplied-alpha output with ONE+ONE blending so the alpha
 * channel builds to opaque where content exists (transparent canvas).
 */

const FADE_IN_SPEED = 1.5;
const DEFAULT_GLOBAL_OPACITY = 0.72;
const DENSITY_BASE_RESOLUTION = 320;
const DENSITY_JITTER_COUNT = 6;
const densityVertexShader = /* glsl */ `
  attribute float aWeight;
  uniform float uPointSize;
  varying float vWeight;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vWeight = aWeight;
    gl_PointSize = uPointSize;
    gl_Position = projectionMatrix * mvPos;
  }
`;
const densityFragmentShader = /* glsl */ `
  varying float vWeight;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float alpha = smoothstep(1.0, 0.0, d);
    alpha = alpha * alpha;
    alpha *= vWeight * 0.36;
    gl_FragColor = vec4(vec3(alpha), alpha);
  }
`;
const passVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
const blurFragmentShader = /* glsl */ `
  uniform sampler2D uInput;
  uniform vec2 uTexelSize;
  uniform vec2 uDirection;
  varying vec2 vUv;

  void main() {
    vec2 offset = uDirection * uTexelSize;
    vec4 color = texture2D(uInput, vUv) * 0.227027;
    color += texture2D(uInput, vUv + offset * 1.384615) * 0.316216;
    color += texture2D(uInput, vUv - offset * 1.384615) * 0.316216;
    color += texture2D(uInput, vUv + offset * 3.230769) * 0.070270;
    color += texture2D(uInput, vUv - offset * 3.230769) * 0.070270;
    gl_FragColor = color;
  }
`;
const compositeFragmentShader = /* glsl */ `
  uniform sampler2D uDensity;
  uniform float uGlobalOpacity;
  uniform float uTime;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    float densityRaw = texture2D(uDensity, vUv).a;
    float density = smoothstep(0.005, 0.24, densityRaw);
    density = pow(density, 1.05);

    float coarseStatic = hash(floor(vUv * vec2(320.0, 210.0) + uTime * 22.0));
    float fineStatic = hash(vUv * vec2(1400.0, 950.0) + vec2(uTime * 55.0, -uTime * 38.0));
    float scanline = 0.95 + 0.05 * sin(vUv.y * 1300.0 + uTime * 18.0);
    float staticNoise = mix(coarseStatic, fineStatic, 0.64) * scanline;
    float staticMask = smoothstep(0.28, 0.98, staticNoise);

    float body = density * mix(0.54, 1.0, staticMask);
    float alpha = body * uGlobalOpacity;
    if (alpha <= 0.0001) discard;

    vec3 lowColor = vec3(14.0 / 255.0, 14.0 / 255.0, 20.0 / 255.0);
    vec3 highColor = vec3(31.0 / 255.0, 31.0 / 255.0, 42.0 / 255.0);
    vec3 baseColor = mix(lowColor, highColor, sqrt(clamp(density, 0.0, 1.0)));

    float tintField = hash(vUv * vec2(67.0, 31.0) + vec2(0.0, uTime * 0.02));
    vec3 warmTint = vec3(196.0 / 255.0, 122.0 / 255.0, 24.0 / 255.0) * 0.03;
    vec3 coolTint = vec3(30.0 / 255.0, 40.0 / 255.0, 68.0 / 255.0) * 0.05;
    vec3 tint = mix(coolTint, warmTint, smoothstep(0.25, 0.75, tintField));
    vec3 finalColor = baseColor + tint * density;

    gl_FragColor = vec4(finalColor * alpha, alpha);
  }
`;
function mulberry32(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class NebulaLayer {
  private densityPoints: THREE.Points | null = null;
  private densityGeometry: THREE.BufferGeometry | null = null;
  private densityMaterial: THREE.ShaderMaterial | null = null;
  private blurMaterial: THREE.ShaderMaterial;
  private compositeMaterial: THREE.ShaderMaterial;
  private densityScene: THREE.Scene;
  private postScene: THREE.Scene;
  private postCamera: THREE.OrthographicCamera;
  private blurQuad: THREE.Mesh;
  private compositeQuad: THREE.Mesh;
  private densityTargetA: THREE.WebGLRenderTarget | null = null;
  private densityTargetB: THREE.WebGLRenderTarget | null = null;
  private fadeProgress = 0;
  private zoomOpacity = 1;
  private lastCount = 0;
  private densityWidth = 0;
  private densityHeight = 0;
  constructor(private scene: THREE.Scene) {
    this.densityScene = new THREE.Scene();
    this.blurMaterial = new THREE.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      transparent: false,
      uniforms: {
        uInput: { value: null },
        uTexelSize: { value: new THREE.Vector2(1, 1) },
        uDirection: { value: new THREE.Vector2(1, 0) },
      },
      vertexShader: passVertexShader,
      fragmentShader: blurFragmentShader,
    });

    this.compositeMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: {
        uDensity: { value: null },
        uGlobalOpacity: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: passVertexShader,
      fragmentShader: compositeFragmentShader,
    });

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.blurQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blurMaterial);
    this.blurQuad.frustumCulled = false;
    this.postScene.add(this.blurQuad);

    this.compositeQuad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      this.compositeMaterial,
    );
    this.compositeQuad.frustumCulled = false;
    this.compositeQuad.renderOrder = 0;
    this.scene.add(this.compositeQuad);
  }
  /** Build from octree cell positions. Rebuilds as more octree data arrives. */
  buildFromPositions(positions: OctreeCellPosition[]): void {
    if (positions.length === 0) return;
    if (positions.length === this.lastCount && this.densityPoints) return;
    this.lastCount = positions.length;
    this.rebuildDensityGeometry(positions);
  }
  animate(delta: number): void {
    this.compositeMaterial.uniforms.uTime.value += delta;
    if (this.fadeProgress < 1) {
      this.fadeProgress = Math.min(1, this.fadeProgress + delta * FADE_IN_SPEED);
    }
    this.applyOpacity();
  }

  setZoomOpacity(opacity: number): void {
    this.zoomOpacity = THREE.MathUtils.clamp(opacity, 0, 1);
    this.applyOpacity();
  }
  resize(width: number, height: number): void {
    const targetSize = this.computeDensitySize(width, height);
    if (
      targetSize.width === this.densityWidth &&
      targetSize.height === this.densityHeight &&
      this.densityTargetA &&
      this.densityTargetB
    ) {
      return;
    }

    this.densityWidth = targetSize.width;
    this.densityHeight = targetSize.height;

    this.densityTargetA?.dispose();
    this.densityTargetB?.dispose();

    const options: THREE.RenderTargetOptions = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false,
    };

    this.densityTargetA = new THREE.WebGLRenderTarget(
      this.densityWidth,
      this.densityHeight,
      options,
    );
    this.densityTargetB = new THREE.WebGLRenderTarget(
      this.densityWidth,
      this.densityHeight,
      options,
    );

    this.blurMaterial.uniforms.uTexelSize.value.set(
      1 / this.densityWidth,
      1 / this.densityHeight,
    );
    this.compositeMaterial.uniforms.uDensity.value = this.densityTargetA.texture;
  }
  renderDensity(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    if (
      !this.densityPoints ||
      !this.densityTargetA ||
      !this.densityTargetB ||
      !this.compositeQuad.visible
    ) {
      return;
    }

    const previousTarget = renderer.getRenderTarget();
    const previousAutoClear = renderer.autoClear;
    renderer.autoClear = true;

    renderer.setRenderTarget(this.densityTargetA);
    renderer.clear(true, true, true);
    renderer.render(this.densityScene, camera);

    this.blurMaterial.uniforms.uInput.value = this.densityTargetA.texture;
    this.blurMaterial.uniforms.uDirection.value.set(1, 0);
    renderer.setRenderTarget(this.densityTargetB);
    renderer.clear(true, true, true);
    renderer.render(this.postScene, this.postCamera);

    this.blurMaterial.uniforms.uInput.value = this.densityTargetB.texture;
    this.blurMaterial.uniforms.uDirection.value.set(0, 1);
    renderer.setRenderTarget(this.densityTargetA);
    renderer.clear(true, true, true);
    renderer.render(this.postScene, this.postCamera);

    this.compositeMaterial.uniforms.uDensity.value = this.densityTargetA.texture;
    renderer.setRenderTarget(previousTarget);
    renderer.autoClear = previousAutoClear;
  }

  private applyOpacity(): void {
    const opacity = this.fadeProgress * this.zoomOpacity * DEFAULT_GLOBAL_OPACITY;
    this.compositeMaterial.uniforms.uGlobalOpacity.value = opacity;
    this.compositeQuad.visible = opacity > 0.0005;
  }
  private rebuildDensityGeometry(positions: OctreeCellPosition[]): void {
    this.disposeDensityGeometry();

    const srcCount = positions.length;
    const extent = this.computeExtent(positions);
    const avgSpacing = extent / Math.cbrt(Math.max(1, srcCount));
    const jitterRadius = avgSpacing * 0.75;
    const count = srcCount * DENSITY_JITTER_COUNT;
    const positionBuffer = new Float32Array(count * 3);
    const weightBuffer = new Float32Array(count);
    const rng = mulberry32(1777);

    let index = 0;
    for (let i = 0; i < srcCount; i++) {
      const source = positions[i];
      const baseWeight = source.isBoundary ? 0.7 : 1.0;
      const localRadius = jitterRadius * (source.isBoundary ? 1.1 : 0.75);
      for (let j = 0; j < DENSITY_JITTER_COUNT; j++) {
        const offset = index * 3;
        const jx = (rng() - 0.5) * localRadius * 2;
        const jy = (rng() - 0.5) * localRadius * 2;
        const jz = (rng() - 0.5) * localRadius * 2;
        positionBuffer[offset] = source.x + jx;
        positionBuffer[offset + 1] = source.y + jy;
        positionBuffer[offset + 2] = source.z + jz;
        weightBuffer[index] = baseWeight * (0.62 + rng() * 0.38);
        index++;
      }
    }

    this.densityGeometry = new THREE.BufferGeometry();
    this.densityGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positionBuffer, 3),
    );
    this.densityGeometry.setAttribute(
      "aWeight",
      new THREE.BufferAttribute(weightBuffer, 1),
    );
    this.densityGeometry.setDrawRange(0, count);

    this.densityMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: {
        uPointSize: { value: 2.8 },
      },
      vertexShader: densityVertexShader,
      fragmentShader: densityFragmentShader,
    });

    this.densityPoints = new THREE.Points(this.densityGeometry, this.densityMaterial);
    this.densityPoints.frustumCulled = false;
    this.densityScene.add(this.densityPoints);
  }
  private computeDensitySize(width: number, height: number): {
    width: number;
    height: number;
  } {
    const safeWidth = Math.max(1, width);
    const safeHeight = Math.max(1, height);
    const aspect = safeWidth / safeHeight;
    if (aspect >= 1) {
      return {
        width: Math.max(
          128,
          Math.round(DENSITY_BASE_RESOLUTION * aspect),
        ),
        height: DENSITY_BASE_RESOLUTION,
      };
    }
    return {
      width: DENSITY_BASE_RESOLUTION,
      height: Math.max(
        128,
        Math.round(DENSITY_BASE_RESOLUTION / aspect),
      ),
    };
  }
  private computeExtent(
    positions: Array<{ x: number; y: number; z: number }>,
  ): number {
    if (positions.length === 0) return 1;
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    for (const p of positions) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.z < minZ) minZ = p.z;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
      if (p.z > maxZ) maxZ = p.z;
    }
    return Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);
  }
  private disposeDensityGeometry(): void {
    if (this.densityPoints) {
      this.densityScene.remove(this.densityPoints);
      this.densityPoints = null;
    }
    this.densityGeometry?.dispose();
    this.densityGeometry = null;
    this.densityMaterial?.dispose();
    this.densityMaterial = null;
  }
  dispose(): void {
    this.disposeDensityGeometry();
    this.scene.remove(this.compositeQuad);
    this.blurQuad.geometry.dispose();
    this.compositeQuad.geometry.dispose();
    this.blurMaterial.dispose();
    this.compositeMaterial.dispose();
    this.densityTargetA?.dispose();
    this.densityTargetA = null;
    this.densityTargetB?.dispose();
    this.densityTargetB = null;
    this.fadeProgress = 0;
    this.zoomOpacity = 1;
    this.lastCount = 0;
  }
}
