import * as THREE from "three";
import type { OctreeCellPosition } from "../../types";
import {
  blurFragmentShader,
  compositeFragmentShader,
  contourFragmentShader,
  densityFragmentShader,
  densityVertexShader,
  passVertexShader,
} from "./nebulaShaders";
const FADE_IN_SPEED = 1.5;
const DEFAULT_GLOBAL_OPACITY = 0.72;
const DENSITY_BASE_RESOLUTION = 320;
const DENSITY_JITTER_COUNT = 6;
const BASE_DENSITY_POINT_SIZE = 2.8;
const DEFAULT_DENSITY_ALPHA = 0.36;
const DEFAULT_CONTOUR_OPACITY = 0.66;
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
  private contourMaterial: THREE.ShaderMaterial;
  private densityScene: THREE.Scene;
  private postScene: THREE.Scene;
  private postCamera: THREE.OrthographicCamera;
  private blurQuad: THREE.Mesh;
  private compositeQuad: THREE.Mesh;
  private contourQuad: THREE.Mesh;
  private densityTargetA: THREE.WebGLRenderTarget | null = null;
  private densityTargetB: THREE.WebGLRenderTarget | null = null;
  private fadeProgress = 0;
  private zoomOpacity = 1;
  private lastCount = 0;
  private densityWidth = 0;
  private densityHeight = 0;
  private rootSpread = 100;
  private baseVisible = true;
  private contourVisible = false;
  private opacityMultiplier = 1;
  private pointSizeMultiplier = 1;
  private contourOpacity = DEFAULT_CONTOUR_OPACITY;
  private densityAlpha = DEFAULT_DENSITY_ALPHA;
  private nearFadeStartFactor = 0.06;
  private nearFadeEndFactor = 0.16;
  private densityMin = 0.005;
  private densityMax = 0.24;
  private densityGamma = 1.05;
  private staticMix = 0.46;
  private tintStrength = 1;
  private scanlineStrength = 0.05;
  private contourEdgeMin = 0.012;
  private contourEdgeMax = 0.05;
  private contourDensityMin = 0.012;
  private contourDensityMax = 0.06;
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
        uDensityMin: { value: this.densityMin },
        uDensityMax: { value: this.densityMax },
        uDensityGamma: { value: this.densityGamma },
        uStaticMix: { value: this.staticMix },
        uTintStrength: { value: this.tintStrength },
        uScanlineStrength: { value: this.scanlineStrength },
      },
      vertexShader: passVertexShader,
      fragmentShader: compositeFragmentShader,
    });
    this.contourMaterial = new THREE.ShaderMaterial({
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
        uTexelSize: { value: new THREE.Vector2(1, 1) },
        uColor: { value: new THREE.Color(0xe8e4dc) },
        uOpacity: { value: this.contourOpacity },
        uEdgeMin: { value: this.contourEdgeMin },
        uEdgeMax: { value: this.contourEdgeMax },
        uContourMin: { value: this.contourDensityMin },
        uContourMax: { value: this.contourDensityMax },
      },
      vertexShader: passVertexShader,
      fragmentShader: contourFragmentShader,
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

    this.contourQuad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      this.contourMaterial,
    );
    this.contourQuad.frustumCulled = false;
    this.contourQuad.renderOrder = 1;
    this.contourQuad.visible = false;
    this.scene.add(this.contourQuad);
  }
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

  setBaseVisible(visible: boolean): void {
    this.baseVisible = visible;
    this.applyOpacity();
  }

  setContourVisible(visible: boolean): void {
    this.contourVisible = visible;
    this.contourQuad.visible = visible;
  }

  setOpacityMultiplier(multiplier: number): void {
    this.opacityMultiplier = THREE.MathUtils.clamp(multiplier, 0, 2.5);
    this.applyOpacity();
  }

  setPointSizeMultiplier(multiplier: number): void {
    this.pointSizeMultiplier = THREE.MathUtils.clamp(multiplier, 0.4, 3.0);
  }

  setContourOpacity(opacity: number): void {
    this.contourOpacity = THREE.MathUtils.clamp(opacity, 0, 1);
    this.contourMaterial.uniforms.uOpacity.value = this.contourOpacity;
  }

  setDensityAlpha(alpha: number): void {
    this.densityAlpha = THREE.MathUtils.clamp(alpha, 0.05, 2);
    if (!this.densityMaterial) return;
    this.densityMaterial.uniforms.uDensityAlpha.value = this.densityAlpha;
  }

  setNearFadeFactors(start: number, end: number): void {
    const clampedStart = THREE.MathUtils.clamp(start, 0.01, 0.8);
    const clampedEnd = THREE.MathUtils.clamp(end, clampedStart + 0.01, 1.4);
    this.nearFadeStartFactor = clampedStart;
    this.nearFadeEndFactor = clampedEnd;
  }

  setDensityCurve(min: number, max: number, gamma: number): void {
    const clampedMin = THREE.MathUtils.clamp(min, 0, 0.2);
    const clampedMax = THREE.MathUtils.clamp(max, clampedMin + 0.005, 1);
    this.densityMin = clampedMin;
    this.densityMax = clampedMax;
    this.densityGamma = THREE.MathUtils.clamp(gamma, 0.3, 3);
    this.compositeMaterial.uniforms.uDensityMin.value = this.densityMin;
    this.compositeMaterial.uniforms.uDensityMax.value = this.densityMax;
    this.compositeMaterial.uniforms.uDensityGamma.value = this.densityGamma;
  }

  setStaticMix(mixAmount: number): void {
    this.staticMix = THREE.MathUtils.clamp(mixAmount, 0, 0.95);
    this.compositeMaterial.uniforms.uStaticMix.value = this.staticMix;
  }

  setTintStrength(strength: number): void {
    this.tintStrength = THREE.MathUtils.clamp(strength, 0, 2);
    this.compositeMaterial.uniforms.uTintStrength.value = this.tintStrength;
  }

  setScanlineStrength(strength: number): void {
    this.scanlineStrength = THREE.MathUtils.clamp(strength, 0, 0.5);
    this.compositeMaterial.uniforms.uScanlineStrength.value = this.scanlineStrength;
  }

  setContourThresholds(
    edgeMin: number,
    edgeMax: number,
    contourMin: number,
    contourMax: number,
  ): void {
    this.contourEdgeMin = THREE.MathUtils.clamp(edgeMin, 0.001, 0.1);
    this.contourEdgeMax = THREE.MathUtils.clamp(
      edgeMax,
      this.contourEdgeMin + 0.001,
      0.2,
    );
    this.contourDensityMin = THREE.MathUtils.clamp(contourMin, 0.001, 0.2);
    this.contourDensityMax = THREE.MathUtils.clamp(
      contourMax,
      this.contourDensityMin + 0.001,
      0.4,
    );
    this.contourMaterial.uniforms.uEdgeMin.value = this.contourEdgeMin;
    this.contourMaterial.uniforms.uEdgeMax.value = this.contourEdgeMax;
    this.contourMaterial.uniforms.uContourMin.value = this.contourDensityMin;
    this.contourMaterial.uniforms.uContourMax.value = this.contourDensityMax;
  }

  setCameraContext(
    cameraPos: THREE.Vector3,
    rootSpread: number,
    cameraDistance: number,
  ): void {
    if (!this.densityMaterial) return;
    this.rootSpread = Math.max(rootSpread, 1);
    this.densityMaterial.uniforms.uCameraPos.value.copy(cameraPos);
    const nearStart = Math.max(6, this.rootSpread * this.nearFadeStartFactor);
    const nearEnd = Math.max(
      nearStart + 2,
      this.rootSpread * this.nearFadeEndFactor,
    );
    this.densityMaterial.uniforms.uNearFadeStart.value = nearStart;
    this.densityMaterial.uniforms.uNearFadeEnd.value = nearEnd;

    const nearT = 1 - THREE.MathUtils.smoothstep(
      cameraDistance,
      this.rootSpread * 0.35,
      this.rootSpread * 1.2,
    );
    this.densityMaterial.uniforms.uPointSize.value =
      BASE_DENSITY_POINT_SIZE * this.pointSizeMultiplier * (1 + nearT * 1.25);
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
    this.contourMaterial.uniforms.uDensity.value = this.densityTargetA.texture;
    this.contourMaterial.uniforms.uTexelSize.value.set(
      1 / this.densityWidth,
      1 / this.densityHeight,
    );
  }
  renderDensity(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    if (
      !this.densityPoints ||
      !this.densityTargetA ||
      !this.densityTargetB ||
      (!this.compositeQuad.visible && !this.contourQuad.visible)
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
    const opacity = this.baseVisible
      ? this.fadeProgress * this.zoomOpacity * DEFAULT_GLOBAL_OPACITY * this.opacityMultiplier
      : 0;
    this.compositeMaterial.uniforms.uGlobalOpacity.value = opacity;
    this.compositeQuad.visible = opacity > 0.0005;
    this.contourQuad.visible = this.contourVisible;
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
        uPointSize: { value: BASE_DENSITY_POINT_SIZE },
        uCameraPos: { value: new THREE.Vector3(0, 0, 0) },
        uNearFadeStart: { value: this.rootSpread * 0.1 },
        uNearFadeEnd: { value: this.rootSpread * 0.24 },
        uDensityAlpha: { value: this.densityAlpha },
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
    this.scene.remove(this.contourQuad);
    this.blurQuad.geometry.dispose();
    this.compositeQuad.geometry.dispose();
    this.contourQuad.geometry.dispose();
    this.blurMaterial.dispose();
    this.compositeMaterial.dispose();
    this.contourMaterial.dispose();
    this.densityTargetA?.dispose();
    this.densityTargetA = null;
    this.densityTargetB?.dispose();
    this.densityTargetB = null;
    this.fadeProgress = 0;
    this.zoomOpacity = 1;
    this.lastCount = 0;
  }
}
